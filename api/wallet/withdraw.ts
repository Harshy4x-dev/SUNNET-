import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const token = typeof req.headers.authorization === "string" && req.headers.authorization.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to request a withdrawal." });
  try {
    const { auth, db } = adminServices();
    const user = await auth.verifyIdToken(token, true);
    if (user.email_verified !== true) return res.status(403).json({ error: "Verify your email before withdrawing." });
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const amount = Number(body?.amount);
    const bankCode = String(body?.bankCode ?? "").trim();
    const accountNumber = String(body?.accountNumber ?? "").trim();
    const accountName = String(body?.accountName ?? "").trim();
    if (!Number.isInteger(amount) || amount < 1000 || amount > 5000000 || !/^\d{10}$/.test(accountNumber) || !bankCode || !accountName) return res.status(400).json({ error: "Enter a valid amount (minimum ₦1,000) and complete bank details." });
    const amountMinor = amount * 100;
    const requestRef = db.collection("walletWithdrawals").doc();
    const walletRef = db.collection("wallets").doc(user.uid);
    await db.runTransaction(async transaction => {
      const wallet = await transaction.get(walletRef);
      const available = Number(wallet.data()?.availableMinor ?? wallet.data()?.balanceMinor ?? 0);
      const balance = Number(wallet.data()?.balanceMinor ?? 0);
      if (available < amountMinor || balance < amountMinor) throw new Error("Your available wallet balance is insufficient.");
      transaction.update(walletRef, { balanceMinor: balance - amountMinor, availableMinor: available - amountMinor, reservedMinor: Number(wallet.data()?.reservedMinor ?? 0) + amountMinor, updatedAt: FieldValue.serverTimestamp() });
      transaction.create(requestRef, { uid: user.uid, amountMinor, currency: "NGN", bankCode, accountNumber, accountName, status: "pending", createdAt: FieldValue.serverTimestamp() });
      transaction.create(db.collection("walletTransactions").doc(requestRef.id), { uid: user.uid, type: "withdrawal", amountMinor: -amountMinor, currency: "NGN", status: "pending", reference: requestRef.id, createdAt: FieldValue.serverTimestamp() });
    });
    return res.status(200).json({ requested: true, requestId: requestRef.id });
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Withdrawal request failed." }); }
}
