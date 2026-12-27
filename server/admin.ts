import type { VercelRequest, VercelResponse } from "./vercel-types.js";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

let initialized = false;

export function adminServices() {
  if (!initialized) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured.");
    let serviceAccount: { projectId?: string; clientEmail?: string; privateKey?: string };
    try { serviceAccount = JSON.parse(raw) as { projectId?: string; clientEmail?: string; privateKey?: string }; }
    catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON."); }
    if (!getApps().length) initializeApp({ credential: cert(serviceAccount) });
    initialized = true;
  }
  return { auth: getAuth(), db: getFirestore() };
}

export async function requireSunnetAdmin(req: VercelRequest, res: VercelResponse) {
  const expectedUid = process.env.SUNNET_ADMIN_UID;
  if (!expectedUid) {
    res.status(503).json({ error: "SUNNET_ADMIN_UID is not configured." });
    return null;
  }
  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    res.status(401).json({ error: "Sign in with the administrator account to continue." });
    return null;
  }
  try {
    const { auth, db } = adminServices();
    const decoded = await auth.verifyIdToken(token, true);
    if (decoded.uid !== expectedUid) {
      res.status(403).json({ error: "Administrator access required." });
      return null;
    }
    return { auth, db, uid: decoded.uid };
  } catch {
    res.status(401).json({ error: "Your session could not be verified. Sign in again." });
    return null;
  }
}

export function methodNotAllowed(res: VercelResponse, allowed: string) {
  res.setHeader("Allow", allowed);
  return res.status(405).json({ error: "Method not allowed." });
}
