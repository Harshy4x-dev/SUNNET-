import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin.js";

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
    if (txRef.startsWith("WALLET-")) {
      const depositRef = db.collection("walletDeposits").doc(txRef);
      await db.runTransaction(async transaction => {
        const deposit = await transaction.get(depositRef);
        if (!deposit.exists) throw new Error("Wallet deposit not found.");
        const depositData = deposit.data()!;
        if (depositData.status === "successful") return;
        if (Math.abs(Number(verified.data?.amount ?? 0) - Number(depositData.amountMinor) / 100) > 0.001) throw new Error("Verified deposit amount does not match.");
        const walletRef = db.collection("wallets").doc(String(depositData.uid));
        const wallet = await transaction.get(walletRef);
        const balance = Number(wallet.data()?.balanceMinor ?? 0);
        const available = Number(wallet.data()?.availableMinor ?? balance);
        transaction.set(walletRef, { uid: depositData.uid, currency: "NGN", balanceMinor: balance + Number(depositData.amountMinor), availableMinor: available + Number(depositData.amountMinor), reservedMinor: Number(wallet.data()?.reservedMinor ?? 0), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        transaction.create(db.collection("walletTransactions").doc(txRef), { uid: depositData.uid, type: "deposit", amountMinor: Number(depositData.amountMinor), currency: "NGN", status: "successful", reference: txRef, createdAt: FieldValue.serverTimestamp() });
        transaction.update(depositRef, { status: "successful", flutterwaveTransactionId: String(transactionId), verifiedAt: FieldValue.serverTimestamp() });
      });
      return res.status(200).json({ received: true, verified: true, walletDeposit: true });
    }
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
      const sellerUids = [...new Set((data.items as Array<{ sellerUid?: string }>).map(item => String(item.sellerUid ?? "")).filter(Boolean))];
      const sellerWalletRefs = sellerUids.map(uid => db.collection("wallets").doc(uid));
      const snapshots = await Promise.all([...orderRefs.flatMap(entry => [transaction.get(entry.orderRef), transaction.get(entry.listingRef)]), ...sellerWalletRefs.map(ref => transaction.get(ref))]);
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
      for (let index = 0; index < sellerUids.length; index++) {
        const uid = sellerUids[index];
        const walletRef = sellerWalletRefs[index];
        const walletSnapshot = snapshots[orderRefs.length * 2 + index];
        const earnings = (data.items as Array<{ sellerUid?: string; subtotalMinor?: number; sellerCommissionMinor?: number }>).filter(item => item.sellerUid === uid).reduce((sum, item) => sum + Number(item.subtotalMinor ?? 0) - Number(item.sellerCommissionMinor ?? 0), 0);
        if (earnings > 0) {
          const balance = Number(walletSnapshot.data()?.balanceMinor ?? 0);
          const available = Number(walletSnapshot.data()?.availableMinor ?? balance);
          transaction.set(walletRef, { uid, currency: "NGN", balanceMinor: balance + earnings, availableMinor: available + earnings, reservedMinor: Number(walletSnapshot.data()?.reservedMinor ?? 0), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
          transaction.create(db.collection("walletTransactions").doc(`SALE-${txRef}-${uid}`), { uid, type: "sale_earning", amountMinor: earnings, currency: "NGN", status: "successful", reference: txRef, createdAt: FieldValue.serverTimestamp() });
        }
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
