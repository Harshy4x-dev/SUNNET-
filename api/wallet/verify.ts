import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const token = typeof req.headers.authorization === "string" && req.headers.authorization.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to verify your deposit." });
  const secret = process.env.FLW_SECRET_KEY;
  if (!secret) return res.status(503).json({ error: "Payment verification is not configured." });
  try {
    const { auth, db } = adminServices();
    const user = await auth.verifyIdToken(token, true);
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const txRef = String(body?.txRef ?? "");
    if (!txRef.startsWith("WALLET-")) return res.status(400).json({ error: "Invalid wallet transaction reference." });
    const ref = db.collection("walletDeposits").doc(txRef);
    const deposit = await ref.get();
    if (!deposit.exists || deposit.data()?.uid !== user.uid) return res.status(404).json({ error: "Wallet deposit not found." });
    const data = deposit.data()!;
    if (data.status === "successful") return res.status(200).json({ verified: true, alreadyCredited: true });
    const transactionId = String(body?.transactionId ?? "");
    if (!transactionId) return res.status(400).json({ error: "Missing Flutterwave transaction ID." });
    const response = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, { headers: { Authorization: `Bearer ${secret}` } });
    const result = await response.json() as { status?: string; data?: { status?: string; tx_ref?: string; currency?: string; amount?: number; id?: number } };
    if (!response.ok || result.status !== "success" || result.data?.status !== "successful" || result.data.tx_ref !== txRef || result.data.currency !== "NGN" || Math.abs(Number(result.data.amount) - Number(data.amountMinor) / 100) > 0.001) return res.status(400).json({ error: "Flutterwave could not verify this deposit." });
    await db.runTransaction(async transaction => {
      const fresh = await transaction.get(ref);
      if (!fresh.exists || fresh.data()?.uid !== user.uid) throw new Error("Deposit record not found.");
      if (fresh.data()?.status === "successful") return;
      const walletRef = db.collection("wallets").doc(user.uid);
      const wallet = await transaction.get(walletRef);
      const balance = Number(wallet.data()?.balanceMinor ?? 0);
      const available = Number(wallet.data()?.availableMinor ?? balance);
      transaction.set(walletRef, { uid: user.uid, currency: "NGN", balanceMinor: balance + Number(data.amountMinor), availableMinor: available + Number(data.amountMinor), reservedMinor: Number(wallet.data()?.reservedMinor ?? 0), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.create(db.collection("walletTransactions").doc(txRef), { uid: user.uid, type: "deposit", amountMinor: Number(data.amountMinor), currency: "NGN", status: "successful", reference: txRef, createdAt: FieldValue.serverTimestamp() });
      transaction.update(ref, { status: "successful", flutterwaveTransactionId: transactionId, verifiedAt: FieldValue.serverTimestamp() });
    });
    return res.status(200).json({ verified: true });
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Deposit verification failed." }); }
}
