import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const token = typeof req.headers.authorization === "string" && req.headers.authorization.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to fund your wallet." });
  const secret = process.env.FLW_SECRET_KEY;
  const redirect = process.env.SUNNET_CHECKOUT_RETURN_URL;
  if (!secret || !redirect) return res.status(503).json({ error: "Wallet funding is not configured yet." });
  try {
    const { auth, db } = adminServices();
    const user = await auth.verifyIdToken(token, true);
    if (!user.email || user.email_verified !== true) return res.status(403).json({ error: "Verify your email before funding your wallet." });
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const naira = Number(body?.amount);
    if (!Number.isFinite(naira) || !Number.isInteger(naira) || naira < 100 || naira > 5000000) return res.status(400).json({ error: "Enter an amount from ₦100 to ₦5,000,000." });
    const amountMinor = naira * 100;
    const txRef = `WALLET-${user.uid.slice(0, 8)}-${crypto.randomUUID()}`;
    const ref = db.collection("walletDeposits").doc(txRef);
    await ref.create({ uid: user.uid, txRef, amountMinor, currency: "NGN", status: "pending", createdAt: FieldValue.serverTimestamp() });
    const response = await fetch("https://api.flutterwave.com/v3/payments", { method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify({ tx_ref: txRef, amount: naira.toFixed(2), currency: "NGN", redirect_url: redirect, customer: { email: user.email, name: user.name ?? "SUNNET customer" }, customizations: { title: "SUNNET Wallet", description: "Add funds to your SUNNET wallet" }, meta: { uid: user.uid, wallet_deposit: true } }) });
    const result = await response.json() as { status?: string; message?: string; data?: { link?: string } };
    if (!response.ok || result.status !== "success" || !result.data?.link) { await ref.update({ status: "initialization_failed" }); throw new Error(result.message ?? "Flutterwave could not start wallet funding."); }
    await ref.update({ paymentLink: result.data.link, initializedAt: FieldValue.serverTimestamp() });
    return res.status(200).json({ checkoutUrl: result.data.link, txRef });
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Wallet funding could not start." }); }
}
