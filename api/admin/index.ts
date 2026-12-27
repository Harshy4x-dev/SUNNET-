import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { FieldValue } from "firebase-admin/firestore";
import { methodNotAllowed, requireSunnetAdmin } from "../../server/admin.js";

const readBody = (body: unknown): Record<string, any> => {
  try { return (typeof body === "string" ? JSON.parse(body) : body) as Record<string, any> || {}; }
  catch { return {}; }
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const route = typeof req.query.route === "string" ? req.query.route : "";
  const admin = await requireSunnetAdmin(req, res);
  if (!admin) return;
  const { db, uid } = admin;

  if (route === "queue") {
    if (req.method !== "GET") return methodNotAllowed(res, "GET");
    try {
      const [sellerSnapshot, listingSnapshot] = await Promise.all([
        db.collection("sellerVerificationRequests").where("status", "==", "pending").limit(100).get(),
        db.collection("listings").where("status", "==", "pending_review").limit(100).get()
      ]);
      const sellers = sellerSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const listings = listingSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      return res.status(200).json({ sellers, listings, counts: { sellers: sellers.length, listings: listings.length } });
    } catch {
      return res.status(500).json({ error: "Could not load the moderation queue." });
    }
  }

  if (route === "orders") {
    if (req.method !== "GET") return methodNotAllowed(res, "GET");
    try {
      const snapshot = await db.collection("orders").orderBy("createdAt", "desc").limit(100).get();
      const orders = snapshot.docs.map(doc => {
        const data = doc.data();
        return { id: doc.id, buyerUid: data.buyerUid, sellerUid: data.sellerUid, title: data.title, quantity: data.quantity, status: data.status, paymentStatus: data.paymentStatus, paymentMethod: data.paymentMethod ?? "unknown", totalDue: data.totalDue ?? null, createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null };
      });
      return res.status(200).json({ orders });
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : "Could not load marketplace orders." });
    }
  }

  if (route === "payment-queue") {
    if (req.method !== "GET") return methodNotAllowed(res, "GET");
    try {
      const snapshot = await db.collection("checkoutSessions").orderBy("createdAt", "desc").limit(200).get();
      const pending = snapshot.docs.filter(doc => {
        const data = doc.data();
        return (data.paymentMethod === "bank_transfer" && data.status === "transfer_pending") || (data.paymentMethod === "cash_on_delivery" && data.status === "cash_due");
      });
      const payments = await Promise.all(pending.map(async doc => {
        const data = doc.data();
        const orderSnapshot = await db.collection("orders").where("checkoutRef", "==", doc.id).get();
        const orders = orderSnapshot.docs.map(order => order.data());
        const ready = data.paymentMethod === "bank_transfer" || (orders.length > 0 && orders.every(order => order.status === "delivered"));
        return ready ? { id: doc.id, ...data, items: (data.items ?? []).map((item: any) => ({ title: item.title, quantity: item.quantity })), createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null } : null;
      }));
      return res.status(200).json({ payments: payments.filter(Boolean) });
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : "Could not load payment reviews." });
    }
  }

  if (route === "moderate") {
    if (req.method !== "POST") return methodNotAllowed(res, "POST");
    const body = readBody(req.body);
    const target = body.target as "seller" | "listing";
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const decision = body.decision as "approve" | "reject";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (!["seller", "listing"].includes(target) || !id || id.length > 160 || !["approve", "reject"].includes(decision)) {
      return res.status(400).json({ error: "A valid target, record ID and decision are required." });
    }
    if (decision === "reject" && !reason) return res.status(400).json({ error: "Add a short reason when rejecting a submission." });
    try {
      await db.runTransaction(async transaction => {
        if (target === "seller") {
          const requestRef = db.collection("sellerVerificationRequests").doc(id);
          const userRef = db.collection("users").doc(id);
          const request = await transaction.get(requestRef);
          const user = await transaction.get(userRef);
          if (!request.exists || !user.exists || request.data()?.status !== "pending") throw new Error("This seller application is no longer pending.");
          transaction.update(userRef, { sellerVerification: decision === "approve" ? "verified" : "rejected", updatedAt: FieldValue.serverTimestamp() });
          transaction.update(requestRef, { status: decision === "approve" ? "approved" : "rejected", reviewReason: reason || null, reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp() });
        } else {
          const listingRef = db.collection("listings").doc(id);
          const listing = await transaction.get(listingRef);
          if (!listing.exists || listing.data()?.status !== "pending_review") throw new Error("This product listing is no longer pending review.");
          transaction.update(listingRef, { status: decision === "approve" ? "active" : "rejected", moderationReason: reason || null, reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
        }
      });
      return res.status(200).json({ success: true, target, id, decision });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : "Moderation action failed." });
    }
  }

  if (route === "payment-review") {
    if (req.method !== "POST") return methodNotAllowed(res, "POST");
    try {
      const body = readBody(req.body);
      const txRef = String(body.txRef ?? "");
      const action = String(body.action ?? "");
      if (!txRef || !["confirm", "reject"].includes(action)) return res.status(400).json({ error: "A valid payment reference and action are required." });
      const sessionRef = db.collection("checkoutSessions").doc(txRef);
      await db.runTransaction(async transaction => {
        const session = await transaction.get(sessionRef);
        if (!session.exists) throw new Error("Checkout record not found.");
        const data = session.data()!;
        const expectedStatus = data.paymentMethod === "bank_transfer" ? "transfer_pending" : data.paymentMethod === "cash_on_delivery" ? "cash_due" : "";
        if (!expectedStatus || data.status !== expectedStatus) throw new Error("This payment is no longer awaiting confirmation.");
        const items = data.items as Array<{ orderId: string; listingId: string; sellerUid: string; quantity: number; subtotalMinor: number; sellerCommissionMinor: number }>;
        if (!Array.isArray(items) || !items.length) throw new Error("Checkout items are missing.");
        const orderRefs = items.map(item => db.collection("orders").doc(item.orderId));
        const listingRefs = items.map(item => db.collection("listings").doc(item.listingId));
        const sellerUids = [...new Set(items.map(item => String(item.sellerUid)))];
        const walletRefs = sellerUids.map(sellerUid => db.collection("wallets").doc(sellerUid));
        const [orders, listings, wallets] = await Promise.all([
          Promise.all(orderRefs.map(ref => transaction.get(ref))),
          Promise.all(listingRefs.map(ref => transaction.get(ref))),
          Promise.all(walletRefs.map(ref => transaction.get(ref)))
        ]);
        if (orders.some(snapshot => !snapshot.exists) || listings.some(snapshot => !snapshot.exists)) throw new Error("An order or product record is missing.");
        if (action === "confirm" && data.paymentMethod === "cash_on_delivery" && orders.some(snapshot => snapshot.data()?.status !== "delivered")) throw new Error("Cash on delivery can only be confirmed after every item in the order is marked delivered.");
        const now = FieldValue.serverTimestamp();
        if (action === "reject") {
          if (data.paymentMethod === "cash_on_delivery") {
            for (let i = 0; i < items.length; i++) transaction.update(orderRefs[i], { paymentStatus: "collection_disputed", paymentReview: "cash_not_confirmed", paymentReviewedBy: uid, paymentReviewedAt: now, updatedAt: now });
            transaction.update(sessionRef, { status: "collection_disputed", paymentReviewedBy: uid, paymentReviewedAt: now, updatedAt: now });
            return;
          }
          for (let i = 0; i < items.length; i++) {
            const listingData = listings[i].data()!;
            transaction.update(listingRefs[i], { inventoryCount: Number(listingData.inventoryCount ?? 0) + items[i].quantity, status: "active", updatedAt: now });
            transaction.update(orderRefs[i], { status: "cancelled", paymentStatus: "failed", paymentReview: "rejected", paymentReviewedBy: uid, updatedAt: now });
          }
          transaction.update(sessionRef, { status: "rejected", paymentReviewedBy: uid, paymentReviewedAt: now, updatedAt: now });
          return;
        }
        for (let i = 0; i < items.length; i++) {
          const orderData = orders[i].data()!;
          transaction.update(orderRefs[i], { status: data.paymentMethod === "bank_transfer" ? "processing" : String(orderData.status), paymentStatus: "successful", paymentReview: "confirmed", paymentConfirmedBy: uid, paymentConfirmedAt: now, updatedAt: now, ...(data.paymentMethod === "cash_on_delivery" ? { cashCollectedAt: now } : { paidAt: now }) });
        }
        for (let i = 0; i < sellerUids.length; i++) {
          const sellerUid = sellerUids[i], wallet = wallets[i];
          const earnings = items.filter(item => item.sellerUid === sellerUid).reduce((sum, item) => sum + Number(item.subtotalMinor) - Number(item.sellerCommissionMinor), 0);
          const balance = Number(wallet.data()?.balanceMinor ?? 0), available = Number(wallet.data()?.availableMinor ?? balance);
          transaction.set(walletRefs[i], { uid: sellerUid, currency: "NGN", balanceMinor: balance + earnings, availableMinor: available + earnings, reservedMinor: Number(wallet.data()?.reservedMinor ?? 0), updatedAt: now }, { merge: true });
          transaction.create(db.collection("walletTransactions").doc(`SALE-${txRef}-${sellerUid}`), { uid: sellerUid, type: "sale_earning", amountMinor: earnings, currency: "NGN", status: "successful", reference: txRef, createdAt: now });
        }
        transaction.update(sessionRef, { status: "paid", paymentReviewedBy: uid, paymentReviewedAt: now, updatedAt: now });
      });
      return res.status(200).json({ success: true, txRef, action });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : "Payment review failed." });
    }
  }

  if (route === "withdrawals") {
    if (req.method === "GET") {
      try {
        const snapshot = await db.collection("walletWithdrawals").where("status", "in", ["pending", "processing"]).orderBy("createdAt", "asc").limit(100).get();
        return res.status(200).json({ withdrawals: snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), createdAt: doc.data().createdAt?.toDate?.()?.toISOString?.() ?? null })) });
      } catch (error) {
        return res.status(500).json({ error: error instanceof Error ? error.message : "Could not load withdrawals." });
      }
    }
    if (req.method !== "POST") return methodNotAllowed(res, "GET, POST");
    try {
      const body = readBody(req.body);
      const id = String(body.id ?? ""), action = String(body.action ?? ""), payoutReference = String(body.payoutReference ?? "").trim();
      if (!id || !["approve", "reject", "paid"].includes(action) || (action === "paid" && !payoutReference)) return res.status(400).json({ error: "A valid withdrawal action is required. Marking paid requires a payout reference." });
      const ref = db.collection("walletWithdrawals").doc(id);
      await db.runTransaction(async transaction => {
        const request = await transaction.get(ref);
        if (!request.exists) throw new Error("Withdrawal request not found.");
        const data = request.data()!;
        const walletRef = db.collection("wallets").doc(String(data.uid));
        const wallet = await transaction.get(walletRef);
        if (!wallet.exists) throw new Error("Wallet record not found.");
        const status = String(data.status);
        if (action === "approve") {
          if (status !== "pending") throw new Error("Only pending withdrawals can be approved.");
          transaction.update(ref, { status: "processing", reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp() });
          transaction.update(db.collection("walletTransactions").doc(id), { status: "processing" });
        } else if (action === "reject") {
          if (!["pending", "processing"].includes(status)) throw new Error("This withdrawal can no longer be rejected.");
          const amount = Number(data.amountMinor), balance = Number(wallet.data()?.balanceMinor ?? 0), reserved = Number(wallet.data()?.reservedMinor ?? 0);
          if (reserved < amount) throw new Error("Reserved wallet balance is inconsistent; contact support.");
          transaction.update(walletRef, { balanceMinor: balance + amount, availableMinor: Number(wallet.data()?.availableMinor ?? balance) + amount, reservedMinor: reserved - amount, updatedAt: FieldValue.serverTimestamp() });
          transaction.update(ref, { status: "rejected", reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp() });
          transaction.update(db.collection("walletTransactions").doc(id), { status: "rejected" });
        } else {
          if (status !== "processing") throw new Error("Approve the withdrawal before marking it paid.");
          const amount = Number(data.amountMinor), reserved = Number(wallet.data()?.reservedMinor ?? 0);
          if (reserved < amount) throw new Error("Reserved wallet balance is inconsistent; contact support.");
          transaction.update(walletRef, { reservedMinor: reserved - amount, updatedAt: FieldValue.serverTimestamp() });
          transaction.update(ref, { status: "paid", payoutReference, paidBy: uid, paidAt: FieldValue.serverTimestamp() });
          transaction.update(db.collection("walletTransactions").doc(id), { status: "successful", payoutReference });
        }
      });
      return res.status(200).json({ updated: true });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : "Withdrawal update failed." });
    }
  }

  return res.status(404).json({ error: "Unknown administrator endpoint." });
}
