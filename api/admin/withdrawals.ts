import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { methodNotAllowed, requireSunnetAdmin } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const admin = await requireSunnetAdmin(req, res);
  if (!admin) return;
  const { db } = admin;
  if (req.method === "GET") {
    const snapshot = await db.collection("walletWithdrawals").where("status", "in", ["pending", "processing"]).orderBy("createdAt", "asc").limit(100).get();
    return res.status(200).json({ withdrawals: snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), createdAt: doc.data().createdAt?.toDate?.()?.toISOString?.() ?? null })) });
  }
  if (req.method !== "POST") return methodNotAllowed(res, "GET, POST");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const id = String(body?.id ?? "");
    const action = String(body?.action ?? "");
    const payoutReference = String(body?.payoutReference ?? "").trim();
    if (!id || !["approve", "reject", "paid"].includes(action) || (action === "paid" && !payoutReference)) return res.status(400).json({ error: "A valid withdrawal action is required. Marking paid requires a payout reference." });
    const ref = db.collection("walletWithdrawals").doc(id);
    await db.runTransaction(async transaction => {
      const request = await transaction.get(ref);
      if (!request.exists) throw new Error("Withdrawal request not found.");
      const data = request.data()!;
      const walletRef = db.collection("wallets").doc(String(data.uid));
      const wallet = await transaction.get(walletRef);
      if (!wallet.exists) throw new Error("Wallet record not found.");
      const status = String(data.status);
      if (action === "approve") {
        if (status !== "pending") throw new Error("Only pending withdrawals can be approved.");
        transaction.update(ref, { status: "processing", reviewedBy: admin.uid, reviewedAt: FieldValue.serverTimestamp() });
        transaction.update(db.collection("walletTransactions").doc(id), { status: "processing" });
      } else if (action === "reject") {
        if (!["pending", "processing"].includes(status)) throw new Error("This withdrawal can no longer be rejected.");
        const amount = Number(data.amountMinor);
        const balance = Number(wallet.data()?.balanceMinor ?? 0);
        const reserved = Number(wallet.data()?.reservedMinor ?? 0);
        if (reserved < amount) throw new Error("Reserved wallet balance is inconsistent; contact support.");
        transaction.update(walletRef, { balanceMinor: balance + amount, availableMinor: Number(wallet.data()?.availableMinor ?? balance) + amount, reservedMinor: reserved - amount, updatedAt: FieldValue.serverTimestamp() });
        transaction.update(ref, { status: "rejected", reviewedBy: admin.uid, reviewedAt: FieldValue.serverTimestamp() });
        transaction.update(db.collection("walletTransactions").doc(id), { status: "rejected" });
      } else {
        if (status !== "processing") throw new Error("Approve the withdrawal before marking it paid.");
        const amount = Number(data.amountMinor);
        const reserved = Number(wallet.data()?.reservedMinor ?? 0);
        if (reserved < amount) throw new Error("Reserved wallet balance is inconsistent; contact support.");
        transaction.update(walletRef, { reservedMinor: reserved - amount, updatedAt: FieldValue.serverTimestamp() });
        transaction.update(ref, { status: "paid", payoutReference, paidBy: admin.uid, paidAt: FieldValue.serverTimestamp() });
        transaction.update(db.collection("walletTransactions").doc(id), { status: "successful", payoutReference });
      }
    });
    return res.status(200).json({ updated: true });
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Withdrawal update failed." }); }
}
