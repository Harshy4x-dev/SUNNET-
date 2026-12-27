import type { VercelRequest, VercelResponse } from "../server/vercel-types.js";
import { createHash } from "node:crypto";
import { adminServices, methodNotAllowed } from "../server/admin.js";

export const config = { api: { bodyParser: { sizeLimit: "4.5mb" } } };

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const UPLOAD_WINDOW_MS = 15 * 60 * 1000;
const MAX_UPLOADS_PER_WINDOW = 5;
const MIME_TO_FORMAT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function decodeImageDataUrl(value: unknown): { bytes: Buffer; mime: string } | null {
  if (typeof value !== "string") return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const mime = match[1];
  const encoded = match[2];
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES || bytes.toString("base64") !== encoded) return null;

  const isJpeg = mime === "image/jpeg" && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = mime === "image/png" && bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const isWebp = mime === "image/webp" && bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!isJpeg && !isPng && !isWebp) return null;
  return { bytes, mime };
}

/** Durable per-user upload throttling; transactionally safe across serverless instances. */
async function reserveUploadSlot(db: ReturnType<typeof adminServices>["db"], uid: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const ref = db.collection("profilePhotoUploadLimits").doc(uid);
  const now = Date.now();
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.exists ? snapshot.data() : undefined;
    const windowStart = typeof data?.windowStartMs === "number" ? data.windowStartMs : 0;
    const count = typeof data?.count === "number" ? data.count : 0;

    if (now - windowStart >= UPLOAD_WINDOW_MS || now < windowStart) {
      transaction.set(ref, { windowStartMs: now, count: 1, updatedAt: new Date(now) });
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (count >= MAX_UPLOADS_PER_WINDOW) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((windowStart + UPLOAD_WINDOW_MS - now) / 1000)) };
    }
    transaction.set(ref, { windowStartMs: windowStart, count: count + 1, updatedAt: new Date(now) });
    return { allowed: true, retryAfterSeconds: 0 };
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  res.setHeader("Cache-Control", "no-store");

  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to upload a profile photo." });

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(503).json({ error: "Profile photo uploads are being configured. Please try again shortly." });
  }

  try {
    const { auth, db } = adminServices();
    const decoded = await auth.verifyIdToken(token, true);
    const account = await auth.getUser(decoded.uid);
    if (!account.emailVerified) return res.status(403).json({ error: "Verify your email before uploading a profile photo." });

    const image = decodeImageDataUrl((req.body as { dataUrl?: unknown } | undefined)?.dataUrl);
    if (!image) return res.status(400).json({ error: "Choose a valid JPG, PNG or WebP image no larger than 3 MB." });

    const slot = await reserveUploadSlot(db, decoded.uid);
    if (!slot.allowed) {
      res.setHeader("Retry-After", String(slot.retryAfterSeconds));
      return res.status(429).json({ error: "Too many profile photo uploads. Please wait before trying again." });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `sunnet/profile-photos/${decoded.uid}`;
    const publicId = "avatar";
    const params = { folder, overwrite: "true", public_id: publicId, timestamp: String(timestamp) };
    const toSign = Object.keys(params).sort().map(key => `${key}=${params[key as keyof typeof params]}`).join("&");
    const signature = createHash("sha1").update(toSign + apiSecret).digest("hex");

    const form = new FormData();
    form.append("file", new Blob([image.bytes], { type: image.mime }), `avatar.${MIME_TO_FORMAT[image.mime]}`);
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", folder);
    form.append("public_id", publicId);
    form.append("overwrite", "true");
    form.append("signature", signature);

    const upload = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, { method: "POST", body: form });
    const result = await upload.json().catch(() => ({})) as { secure_url?: unknown; public_id?: unknown; format?: unknown; bytes?: unknown; error?: { message?: string } };
    if (!upload.ok) {
      console.error("SUNNET Cloudinary upload rejected", { status: upload.status, message: result.error?.message });
      return res.status(502).json({ error: "The photo service could not accept your image. Please try again." });
    }

    let secureUrl: URL | null = null;
    try {
      if (typeof result.secure_url === "string") secureUrl = new URL(result.secure_url);
    } catch {
      secureUrl = null;
    }
    const expectedCloudinaryPath = `/${cloudName}/image/upload/`;
    if (!secureUrl || secureUrl.protocol !== "https:" || secureUrl.hostname !== "res.cloudinary.com" ||
        !secureUrl.pathname.startsWith(expectedCloudinaryPath) ||
        !(result.public_id === publicId || result.public_id === `${folder}/${publicId}`) || result.format !== MIME_TO_FORMAT[image.mime] ||
        typeof result.bytes !== "number" || result.bytes !== image.bytes.length || result.bytes > MAX_PHOTO_BYTES) {
      console.error("SUNNET Cloudinary returned unexpected upload metadata");
      return res.status(502).json({ error: "The photo service returned an unexpected result. Please try again." });
    }

    return res.status(200).json({ secureUrl: secureUrl.toString() });
  } catch (error) {
    console.error("SUNNET profile photo upload error", error);
    return res.status(401).json({ error: "Your sign-in session could not be verified. Sign in again." });
  }
}
