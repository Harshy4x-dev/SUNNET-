import type { VercelRequest, VercelResponse } from "@vercel/node";
import { methodNotAllowed } from "../../server/admin.js";
import { sendSunnetOtp } from "../../server/emailOtp.js";
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try { return await sendSunnetOtp(req, res); }
  catch (error) { console.error("SUNNET send OTP error", error); return res.status(500).json({ error: "We couldn't send your verification code. Please try again." }); }
}
