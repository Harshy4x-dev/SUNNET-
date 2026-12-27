import type { VercelRequest, VercelResponse } from "../server/vercel-types.js";
import { createHash, randomUUID } from "node:crypto";
import { adminServices, methodNotAllowed } from "../server/admin.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");

  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in before uploading listing images." });

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(503).json({ error: "Listing image uploads are being configured. Please try again shortly." });
  }

  try {
    const { auth, db } = adminServices();
    const decoded = await auth.verifyIdToken(token, true);
    const account = await auth.getUser(decoded.uid);
    if (!account.emailVerified) return res.status(403).json({ error: "Verify your email before uploading listing images." });

    const seller = await db.collection("users").doc(decoded.uid).get();
    const sellerData = seller.data();
    if (!seller.exists || sellerData?.sellerVerification !== "verified" || sellerData?.status !== "active") {
      return res.status(403).json({ error: "An active verified seller account is required to upload listing images." });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `sunnet/listing-images/${decoded.uid}`;
    const publicId = randomUUID();
    const params = { folder, public_id: publicId, timestamp: String(timestamp) };
    const toSign = Object.keys(params).sort().map(key => `${key}=${params[key as keyof typeof params]}`).join("&");
    const signature = createHash("sha1").update(toSign + apiSecret).digest("hex");

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ cloudName, apiKey, timestamp, folder, publicId, signature });
  } catch (error) {
    console.error("SUNNET listing image signature error", error);
    return res.status(401).json({ error: "Your seller session could not be verified. Sign in again." });
  }
}
