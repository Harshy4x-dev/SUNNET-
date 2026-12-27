import type { VercelRequest, VercelResponse } from "./vercel-types.js";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { adminServices } from "./admin.js";
export function parseOtpBody(value: unknown): Record<string, unknown> {
  if (typeof value === "string") { try { return JSON.parse(value) as Record<string, unknown>; } catch { return {}; } }
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}
export function bearerToken(req: VercelRequest) {
  const header = req.headers.authorization;
  return typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
}
export function otpHash(uid: string, code: string) {
  const secret = process.env.EMAIL_OTP_SECRET;
  if (!secret) throw new Error("EMAIL_OTP_SECRET is not configured.");
  return createHash("sha256").update(uid + ":" + code + ":" + secret).digest("hex");
}
export async function sendSunnetOtp(req: VercelRequest, res: VercelResponse) {
  const token = bearerToken(req);
  if (!token) return res.status(401).json({ error: "Sign in to verify your email." });
  const { auth, db } = adminServices();
  let decoded;
  try { decoded = await auth.verifyIdToken(token, true); } catch { return res.status(401).json({ error: "Your session expired. Sign in again." }); }
  const account = await auth.getUser(decoded.uid);
  if (!account.email) return res.status(400).json({ error: "This account does not have an email address." });
  if (account.emailVerified) return res.status(200).json({ success: true, alreadyVerified: true, message: "Your email is already verified." });
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.SUNNET_EMAIL_FROM;
  if (!apiKey || !from || !process.env.EMAIL_OTP_SECRET) return res.status(503).json({ error: "Email verification is not configured yet. Please contact SUNNET support." });
  const ref = db.collection("emailVerificationOtps").doc(decoded.uid);
  const previous = await ref.get();
  const now = Date.now();
  const lastSent = Number(previous.data()?.lastSentAtMs ?? 0);
  if (now - lastSent < 60_000) return res.status(429).json({ error: "Please wait before requesting another code.", retryAfter: Math.ceil((60_000 - (now-lastSent))/1000) });
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = otpHash(decoded.uid, code);
  const expiresAt = new Date(now + 10 * 60_000);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to: [account.email], subject: "Your SUNNET verification code",
      html: `<!doctype html><html><body style="margin:0;background:#08121e;padding:32px 16px;font-family:Arial,sans-serif;color:#f4f6f8"><div style="max-width:480px;margin:auto;background:#101d2a;border:1px solid #ffffff20;border-radius:22px;overflow:hidden"><div style="height:5px;background:linear-gradient(90deg,#f9a008 0 35%,#1f7a5a 35% 70%,#38e1ff 70%)"></div><div style="padding:30px"><p style="color:#f9a008;font-weight:bold;letter-spacing:3px">SUNNET</p><h1 style="font-size:25px">Verify your email</h1><p style="color:#aab7c5;line-height:1.6">Use this one-time code to finish setting up your SUNNET account.</p><div style="margin:28px 0;padding:18px;text-align:center;background:#08121e;border:1px solid #f9a00855;border-radius:14px;font-size:34px;font-weight:bold;letter-spacing:10px;color:#ffffff">${code}</div><p style="color:#aab7c5">This code expires in 10 minutes. Never share it with anyone.</p><p style="font-size:12px;color:#77889a">If you didn't request this code, you can safely ignore this email.</p></div></div></body></html>`
    })
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("SUNNET OTP email delivery failed", response.status, detail.slice(0, 500));
    return res.status(502).json({ error: "We couldn't deliver your verification code. Please try again shortly." });
  }
  await ref.set({ uid: decoded.uid, email: account.email.toLowerCase(), codeHash, attempts: 0, createdAtMs: now, lastSentAtMs: now, expiresAt, updatedAt: new Date(now) });
  return res.status(200).json({ success: true, expiresIn: 600, resendIn: 60, message: "A six-digit verification code has been sent to your email." });
}
export function safeHashEqual(a: string, b: string) {
  const left = Buffer.from(a, "hex"), right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}
