import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin";

const jsonBody = (body: unknown): Record<string, unknown> | null => {
  try { return (typeof body === "string" ? JSON.parse(body) : body) as Record<string, unknown>; }
  catch { return null; }
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  const authorization = req.headers.authorization;
  const token = typeof authorization === "string" && authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to continue to checkout." });
  const { FLW_SECRET_KEY, SUNNET_CHECKOUT_RETURN_URL } = process.env;
  if (!FLW_SECRET_KEY || !SUNNET_CHECKOUT_RETURN_URL) return res.status(503).json({ error: "Checkout is not configured yet." });
  const body = jsonBody(req.body);
  if (!body || Object.keys(body).length) return res.status(400).json({ error: "Checkout does not accept client-supplied prices or order details." });

  try {
    const { auth, db } = adminServices();
    const decoded = await auth.verifyIdToken(token, true);
    if (decoded.email_verified !== true || !decoded.email) return res.status(403).json({ error: "Verify your email before checkout." });
    const buyerRef = db.collection("users").doc(decoded.uid);
    const buyer = await buyerRef.get();
    if (!buyer.exists || buyer.data()?.status !== "active") return res.status(403).json({ error: "Your SUNNET account is not active." });
    const buyerCountry = String(buyer.data()?.countryCode ?? "NG");

    const cartSnapshot = await db.collection("carts").doc(decoded.uid).collection("items").get();
    if (cartSnapshot.empty || cartSnapshot.size > 20) return res.status(400).json({ error: "Your cart must contain between 1 and 20 products." });
    const items: Array<{ listingId: string; sellerUid: string; title: string; quantity: number; unitPriceMinor: number; subtotalMinor: number; sellerCommissionMinor: number; orderId: string }> = [];
    let checkoutCurrency = "";
    for (const cartItem of cartSnapshot.docs) {
      const quantity = Number(cartItem.data().quantity);
      const listing = await db.collection("listings").doc(cartItem.id).get();
      const data = listing.data();
      if (!listing.exists || data?.status !== "active" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > Number(data.inventoryCount ?? 0)) {
        return res.status(409).json({ error: "A product in your cart is unavailable or has insufficient stock. Refresh your cart and try again." });
      }
      const listingCountry = String(data.countryCode ?? "NG");
      const itemCurrency = String(data.price?.currency ?? "NGN");
      const supportedCurrencies = ["NGN", "USD", "GBP", "EUR", "KES", "GHS", "ZAR"];
      if (listingCountry !== buyerCountry) return res.status(409).json({ error: "Your cart contains an item from another country. Change your marketplace country or remove that item." });
      if (!supportedCurrencies.includes(itemCurrency)) return res.status(409).json({ error: `Checkout in ${itemCurrency} is not available yet. Browse products in a supported payment market.` });
      if (checkoutCurrency && checkoutCurrency !== itemCurrency) return res.status(409).json({ error: "Your cart must contain products priced in one currency." });
      checkoutCurrency = itemCurrency;
      const unitPriceMinor = Number(data.price?.amountMinor);
      if (!Number.isSafeInteger(unitPriceMinor) || unitPriceMinor < 1) return res.status(409).json({ error: "A product has an invalid price and cannot be checked out." });
      const subtotalMinor = unitPriceMinor * quantity;
      if (!Number.isSafeInteger(subtotalMinor)) return res.status(400).json({ error: "Cart total is too large." });
      const orderId = db.collection("orders").doc().id;
      items.push({ listingId: listing.id, sellerUid: String(data.sellerUid), title: String(data.title), quantity, unitPriceMinor, subtotalMinor, sellerCommissionMinor: Math.round(subtotalMinor * 0.02), orderId });
    }
    const subtotalMinor = items.reduce((sum, item) => sum + item.subtotalMinor, 0);
    const buyerFeeMinor = Math.round(subtotalMinor * 0.01);
    const totalMinor = subtotalMinor + buyerFeeMinor;
    if (!Number.isSafeInteger(totalMinor) || totalMinor < 100) return res.status(400).json({ error: "The checkout total is below Flutterwave's minimum supported amount." });
    const txRef = `SUNNET-${decoded.uid.slice(0, 8)}-${crypto.randomUUID()}`;
    const sessionRef = db.collection("checkoutSessions").doc(txRef);
    const batch = db.batch();
    batch.create(sessionRef, { txRef, buyerUid: decoded.uid, buyerEmail: decoded.email, items, subtotalMinor, buyerFeeMinor, totalMinor, currency: checkoutCurrency, countryCode: buyerCountry, status: "pending", createdAt: FieldValue.serverTimestamp() });
    for (const item of items) batch.create(db.collection("orders").doc(item.orderId), {
      buyerUid: decoded.uid, sellerUid: item.sellerUid, listingId: item.listingId, title: item.title,
      quantity: item.quantity, itemSubtotal: { amountMinor: item.subtotalMinor, currency: checkoutCurrency },
      buyerServiceFee: { amountMinor: Math.round(item.subtotalMinor * 0.01), currency: checkoutCurrency },
      sellerCommission: { amountMinor: item.sellerCommissionMinor, currency: checkoutCurrency },
      totalDue: { amountMinor: item.subtotalMinor + Math.round(item.subtotalMinor * 0.01), currency: checkoutCurrency },
      checkoutRef: txRef, status: "awaiting_payment", paymentStatus: "initiated", countryCode: buyerCountry, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();

    const payment = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${FLW_SECRET_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: (totalMinor / 100).toFixed(2), currency: checkoutCurrency,
        redirect_url: SUNNET_CHECKOUT_RETURN_URL,
        customer: { email: decoded.email, name: String(buyer.data()?.displayName ?? decoded.name ?? "SUNNET customer") },
        customizations: { title: "SUNNET Marketplace", description: "Secure marketplace checkout" },
        meta: { buyer_uid: decoded.uid, checkout_ref: txRef }
      })
    });
    const paymentData = await payment.json() as { status?: string; message?: string; data?: { link?: string } };
    if (!payment.ok || paymentData.status !== "success" || !paymentData.data?.link) throw new Error(paymentData.message ?? "Flutterwave could not create a checkout session.");
    await sessionRef.update({ paymentLink: paymentData.data.link, flutterwaveInitializedAt: FieldValue.serverTimestamp() });
    return res.status(200).json({ checkoutUrl: paymentData.data.link, txRef });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout could not be initialized.";
    return res.status(500).json({ error: message });
  }
}
