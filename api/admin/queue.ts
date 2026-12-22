import type { VercelRequest, VercelResponse } from "@vercel/node";
import { methodNotAllowed, requireSunnetAdmin } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  const admin = await requireSunnetAdmin(req, res);
  if (!admin) return;
  try {
    const [sellerSnapshot, listingSnapshot] = await Promise.all([
      admin.db.collection("sellerVerificationRequests").where("status", "==", "pending").limit(100).get(),
      admin.db.collection("listings").where("status", "==", "pending_review").limit(100).get()
    ]);
    const sellers = sellerSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const listings = listingSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return res.status(200).json({ sellers, listings, counts: { sellers: sellers.length, listings: listings.length } });
  } catch {
    return res.status(500).json({ error: "Could not load the moderation queue." });
  }
}
