import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin.js";

const readBody = (value: unknown): Record<string, unknown> | null => {
  try { return (typeof value === "string" ? JSON.parse(value) : value) as Record<string, unknown>; }
  catch { return null; }
};
const validPoint = (value: unknown): value is { lat:number; lng:number } => {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    Number(point.lat) >= -90 && Number(point.lat) <= 90 &&
    Number(point.lng) >= -180 && Number(point.lng) <= 180;
};
const allowedStatus = ["processing", "dispatched", "out_for_delivery", "delivered"] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to access your orders." });
  try {
    const { auth, db } = adminServices();
    const user = await auth.verifyIdToken(token, true);
    if (user.email_verified !== true) return res.status(403).json({ error: "Verify your email first." });

    if (req.method === "GET") {
      const [asBuyer, asSeller] = await Promise.all([
        db.collection("orders").where("buyerUid", "==", user.uid).get(),
        db.collection("orders").where("sellerUid", "==", user.uid).get()
      ]);
      const docs = new Map<string, any>();
      [...asBuyer.docs, ...asSeller.docs].forEach(doc => docs.set(doc.id, doc));
      const orders = [...docs.values()].map(doc => {
        const data = doc.data();
        const iso = (value: any) => value?.toDate?.()?.toISOString?.() ?? null;
        return { id: doc.id, ...data, createdAt: iso(data.createdAt), updatedAt: iso(data.updatedAt),
          paidAt: iso(data.paidAt), deliveredAt: iso(data.deliveredAt),
          buyerReview: data.buyerReview ? { ...data.buyerReview, createdAt: iso(data.buyerReview.createdAt) } : null,
          trackingLocation: data.trackingLocation ? { ...data.trackingLocation, updatedAt: iso(data.trackingLocation.updatedAt) } : null,
          deliveryLocation: data.deliveryLocation ?? null,
          trackingEvents: Array.isArray(data.trackingEvents) ? data.trackingEvents.map((event: any) => ({ ...event, at: iso(event.at) })) : [] };
      }).sort((a:any,b:any) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
      return res.status(200).json({ orders });
    }

    if (req.method !== "POST") return methodNotAllowed(res, "GET, POST");
    const body = readBody(req.body);
    const orderId = String(body?.orderId ?? "");
    const action = String(body?.action ?? "");
    if (!orderId) return res.status(400).json({ error: "Order ID is required." });
    const orderRef = db.collection("orders").doc(orderId);
    await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(orderRef);
      if (!snapshot.exists) throw new Error("Order not found.");
      const order = snapshot.data()!;
      const now = FieldValue.serverTimestamp();
      if (action === "set_destination") {
        if (order.buyerUid !== user.uid) throw new Error("Only the buyer can set the delivery destination.");
        if (!validPoint(body?.location)) throw new Error("A valid GPS location is required.");
        if (["delivered", "cancelled"].includes(String(order.status))) throw new Error("This order is no longer active.");
        transaction.update(orderRef, { deliveryLocation: { lat: Number(body.location.lat), lng: Number(body.location.lng), sharedAt: now }, updatedAt: now,
          trackingEvents: FieldValue.arrayUnion({ status: "destination_shared", note: "Buyer shared a delivery pin.", at: new Date() }) });
        return;
      }
      if (action === "share_location") {
        if (order.sellerUid !== user.uid) throw new Error("Only the assigned seller or delivery account can share this location.");
        if (!validPoint(body?.location)) throw new Error("A valid GPS location is required.");
        if (!["dispatched", "out_for_delivery"].includes(String(order.status))) throw new Error("Location sharing is available after dispatch.");
        transaction.update(orderRef, { trackingLocation: { lat: Number(body.location.lat), lng: Number(body.location.lng), updatedAt: now }, updatedAt: now });
        return;
      }
      if (action === "submit_review") {
        if (order.buyerUid !== user.uid) throw new Error("Only the buyer can review this order.");
        if (String(order.status) !== "delivered") throw new Error("You can review this seller after delivery.");
        if (order.buyerReview) throw new Error("A review has already been submitted for this order.");
        const rating = Number(body?.rating);
        const comment = String(body?.comment ?? "").trim();
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Choose a rating from 1 to 5 stars.");
        if (comment.length > 500) throw new Error("Your review must be 500 characters or fewer.");
        transaction.update(orderRef, { buyerReview: { buyerUid: user.uid, rating, comment, createdAt: new Date() }, updatedAt: now });
        return;
      }
      if (action === "update_status") {
        if (order.sellerUid !== user.uid) throw new Error("Only the assigned seller can update this order.");
        const next = String(body?.status);
        if (!(allowedStatus as readonly string[]).includes(next)) throw new Error("Invalid order status.");
        const current = String(order.status);
        const transitions: Record<string,string[]> = {
          paid: ["processing"], awaiting_payment: [], processing: ["dispatched"],
          dispatched: ["out_for_delivery", "delivered"], out_for_delivery: ["delivered"]
        };
        if (!transitions[current]?.includes(next)) throw new Error("This order status transition is not allowed.");
        const labels: Record<string,string> = { processing:"Seller is preparing your order.", dispatched:"Order has been dispatched.", out_for_delivery:"Your order is out for delivery.", delivered:"Order delivered successfully." };
        const event = { status: next, note: labels[next], at: new Date() };
        transaction.update(orderRef, { status: next, updatedAt: now, trackingEvents: FieldValue.arrayUnion(event),
          ...(next === "delivered" ? { deliveredAt: now, trackingLocation: FieldValue.delete() } : {}) });
        return;
      }
      throw new Error("Unsupported order action.");
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Order request failed.";
    const status = /Only the|transition|valid GPS|no longer active|not found|Unsupported/.test(message) ? 403 : 400;
    return res.status(status).json({ error: message });
  }
}
