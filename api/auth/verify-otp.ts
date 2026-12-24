import type { VercelRequest, VercelResponse } from "@vercel/node";
import { adminServices, methodNotAllowed } from "../../server/admin.js";
import { bearerToken, otpHash, parseOtpBody, safeHashEqual } from "../../server/emailOtp.js";
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const token = bearerToken(req);
  if (!token) return res.status(401).json({ error: "Sign in to verify your email." });
  const code = String(parseOtpBody(req.body).code ?? "").trim();
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: "Enter the six-digit code from your email." });
  try {
    const { auth, db } = adminServices();
    const decoded = await auth.verifyIdToken(token, true);
    const account = await auth.getUser(decoded.uid);
    if (!account.email) return res.status(400).json({ error: "Your account has no email address." });
    if (account.emailVerified) return res.status(200).json({ success: true, alreadyVerified: true });
    const ref = db.collection("emailVerificationOtps").doc(decoded.uid);
    const snapshot = await ref.get();
    if (!snapshot.exists) return res.status(400).json({ error: "Your code has expired or was not requested. Send a new code." });
    const data = snapshot.data()!;
    if (String(data.email).toLowerCase() !== account.email.toLowerCase()) return res.status(403).json({ error: "The verification request does not match this account." });
    if (Date.now() > Number(data.expiresAt?.toMillis?.() ?? 0)) { await ref.delete(); return res.status(400).json({ error: "Your code has expired. Request a new one." }); }
    const attempts = Number(data.attempts ?? 0);
    if (attempts >= 5) { await ref.delete(); return res.status(429).json({ error: "Too many incorrect attempts. Request a new code." }); }
    const expected = otpHash(decoded.uid, code);
    if (!safeHashEqual(String(data.codeHash ?? ""), expected)) {
      const next = attempts + 1;
      if (next >= 5) await ref.delete(); else await ref.update({ attempts: next });
      return res.status(next >= 5 ? 429 : 400).json({ error: next >= 5 ? "Too many incorrect attempts. Request a new code." : `That code isn't correct. ${5-next} attempts remaining.` });
    }
    await auth.updateUser(decoded.uid, { emailVerified: true });
    await ref.delete();
    return res.status(200).json({ success: true, message: "Your email is verified. Welcome to SUNNET." });
  } catch (error) {
    console.error("SUNNET verify OTP error", error);
    return res.status(500).json({ error: "We couldn't verify your code. Please try again." });
  }
}
