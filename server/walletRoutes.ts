import type { VercelRequest, VercelResponse } from "./vercel-types.js";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "./admin.js";


export async function walletReadHandler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to view your wallet." });
  try {
    const { auth, db } = adminServices();
    const user = await auth.verifyIdToken(token, true);
    if (user.email_verified !== true) return res.status(403).json({ error: "Verify your email to use your wallet." });
    const walletRef = db.collection("wallets").doc(user.uid);
    const wallet = await walletRef.get();
    if (!wallet.exists) await walletRef.create({ uid: user.uid, currency: "NGN", balanceMinor: 0, availableMinor: 0, reservedMinor: 0, createdAt: new Date(), updatedAt: new Date() });
    const current = (await walletRef.get()).data()!;
    const tx = await db.collection("walletTransactions").where("uid", "==", user.uid).orderBy("createdAt", "desc").limit(30).get();
    return res.status(200).json({ wallet: { balanceMinor: Number(current.balanceMinor ?? 0), availableMinor: Number(current.availableMinor ?? current.balanceMinor ?? 0), reservedMinor: Number(current.reservedMinor ?? 0), currency: "NGN" }, transactions: tx.docs.map(d => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toDate?.()?.toISOString?.() ?? null })) });
  } catch (error) { return res.status(401).json({ error: error instanceof Error ? error.message : "Could not load wallet." }); }
}



export async function walletDepositHandler(req: VercelRequest, res: VercelResponse) {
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



export async function walletVerifyHandler(req: VercelRequest, res: VercelResponse) {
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



export async function walletWithdrawHandler(req: VercelRequest, res: VercelResponse) {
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
