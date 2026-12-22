import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { methodNotAllowed, requireSunnetAdmin } from "../../server/admin";

type Decision = "approve" | "reject";
type Target = "seller" | "listing";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const admin = await requireSunnetAdmin(req, res);
  if (!admin) return;
  let body: Record<string, unknown> | null = null;
  try { body = typeof req.body === "string" ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: "Request body must be valid JSON." }); }
  const target = body?.target as Target;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const decision = body?.decision as Decision;
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (!["seller", "listing"].includes(target) || !id || id.length > 160 || !["approve", "reject"].includes(decision)) {
    return res.status(400).json({ error: "A valid target, record ID and decision are required." });
  }
  if (decision === "reject" && !reason) return res.status(400).json({ error: "Add a short reason when rejecting a submission." });

  try {
    const { db, uid } = admin;
    await db.runTransaction(async transaction => {
      if (target === "seller") {
        const requestRef = db.collection("sellerVerificationRequests").doc(id);
        const userRef = db.collection("users").doc(id);
        const request = await transaction.get(requestRef);
        const user = await transaction.get(userRef);
        if (!request.exists || !user.exists || request.data()?.status !== "pending") {
          throw new Error("This seller application is no longer pending.");
        }
        if (decision === "approve") {
          transaction.update(userRef, { sellerVerification: "verified", updatedAt: FieldValue.serverTimestamp() });
        } else {
          transaction.update(userRef, { sellerVerification: "rejected", updatedAt: FieldValue.serverTimestamp() });
        }
        transaction.update(requestRef, {
          status: decision === "approve" ? "approved" : "rejected",
          reviewReason: reason || null,
          reviewedBy: uid,
          reviewedAt: FieldValue.serverTimestamp()
        });
      } else {
        const listingRef = db.collection("listings").doc(id);
        const listing = await transaction.get(listingRef);
        if (!listing.exists || listing.data()?.status !== "pending_review") {
          throw new Error("This product listing is no longer pending review.");
        }
        transaction.update(listingRef, {
          status: decision === "approve" ? "active" : "rejected",
          moderationReason: reason || null,
          reviewedBy: uid,
          reviewedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    });
    return res.status(200).json({ success: true, target, id, decision });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Moderation action failed.";
    return res.status(409).json({ error: message });
  }
}
