import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const secretHash = process.env.FLW_SECRET_HASH;
  const signature = req.headers["verif-hash"];
  if (!secretHash || typeof signature !== "string" || signature !== secretHash) return res.status(401).json({ error: "Invalid webhook signature." });
  const payload = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  const transactionId = payload?.data?.id;
  const txRef = payload?.data?.tx_ref;
  if (!transactionId || typeof txRef !== "string") return res.status(400).json({ error: "Invalid payment notification." });
  const secretKey = process.env.FLW_SECRET_KEY;
  if (!secretKey) return res.status(503).json({ error: "Payment verification is not configured." });
  try {
    const verification = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(transactionId))}/verify`, {
      headers: { Authorization: `Bearer ${secretKey}` }
    });
    const verified = await verification.json() as { status?: string; data?: { status?: string; tx_ref?: string; currency?: string; amount?: number; id?: number } };
    if (!verification.ok || verified.status !== "success" || verified.data?.status !== "successful" || verified.data.tx_ref !== txRef || verified.data.currency !== "NGN") {
      return res.status(200).json({ received: true, verified: false });
    }
    const { db } = adminServices();
    const sessionRef = db.collection("checkoutSessions").doc(txRef);
    await db.runTransaction(async transaction => {
      const session = await transaction.get(sessionRef);
      if (!session.exists) throw new Error("Checkout session not found.");
      const data = session.data()!;
      if (data.status === "paid") return;
      const expectedAmount = Number(data.totalMinor) / 100;
      if (Math.abs(Number(verified.data?.amount ?? 0) - expectedAmount) > 0.001) throw new Error("Verified payment amount does not match checkout.");
      const orderRefs = (data.items as Array<{ orderId: string; listingId: string; quantity: number }>).map(item => ({
        item, orderRef: db.collection("orders").doc(item.orderId), listingRef: db.collection("listings").doc(item.listingId)
      }));
      const snapshots = await Promise.all(orderRefs.flatMap(entry => [transaction.get(entry.orderRef), transaction.get(entry.listingRef)]));
      for (let index = 0; index < orderRefs.length; index++) {
        const orderSnapshot = snapshots[index * 2], listingSnapshot = snapshots[index * 2 + 1];
        const { item, orderRef, listingRef } = orderRefs[index];
        if (!orderSnapshot.exists || !listingSnapshot.exists) throw new Error("An order or product record is missing.");
        const listingData = listingSnapshot.data()!;
        if (listingData.status !== "active" || Number(listingData.inventoryCount) < item.quantity) throw new Error("Product stock changed before payment confirmation; manual review is required.");
        const remaining = Number(listingData.inventoryCount) - item.quantity;
        transaction.update(listingRef, { inventoryCount: remaining, status: remaining === 0 ? "sold" : "active", updatedAt: FieldValue.serverTimestamp() });
        transaction.update(orderRef, { status: "paid", paymentStatus: "successful", paidAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      }
      transaction.update(sessionRef, { status: "paid", flutterwaveTransactionId: String(transactionId), paidAt: FieldValue.serverTimestamp() });
      for (const item of data.items as Array<{ listingId: string }>) {
        transaction.delete(db.collection("carts").doc(String(data.buyerUid)).collection("items").doc(item.listingId));
      }
    });
    return res.status(200).json({ received: true, verified: true });
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : "Webhook processing failed." });
  }
}
