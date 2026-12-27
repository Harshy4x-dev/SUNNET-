import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { methodNotAllowed } from "../../server/admin.js";
import { sendSunnetOtp } from "../../server/emailOtp.js";
import { verifyEmailHandler } from "../../server/authRoutes.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const route = typeof req.query.route === "string" ? req.query.route : "";
  if (route === "send-otp") {
    if (req.method !== "POST") return methodNotAllowed(res, "POST");
    try { return await sendSunnetOtp(req, res); }
    catch (error) { console.error("SUNNET send OTP error", error); return res.status(500).json({ error: "We couldn't send your verification code. Please try again." }); }
  }
  if (route === "verify-otp") return verifyEmailHandler(req, res);
  return res.status(404).json({ error: "Unknown authentication endpoint." });
}