# SUNNET expansion delivery plan

All 20 requested ideas are approved for delivery in the existing SUNNET application. This plan is staged so core marketplace, payments, seller verification and existing customer journeys remain stable.

## Stage 0 — Safety and foundation
- Preserve unified accounts, seller verification, existing wallet and checkout methods.
- Establish typed contracts for new marketplace data.
- Implement server-authoritative writes, ownership checks, moderation and country scoping.
- Add feature-level loading and graceful empty/error states.

## Stage 1 — Buyer experience
1. Smart wishlist, saved collections and price-drop alerts.
2. Product comparison.
3. Flash deals with explicit start/end times and stock limits.
4. Recently viewed products.
5. Product questions and seller answers.
6. SUNNET Discover feed with moderated media.
7. Seller storefronts and seller following.
8. Group deals with capacity, expiry and payment-safe reservations.
9. Live auctions with server-timed bidding and VIP access controls.
10. Rewards ledger with idempotent, server-confirmed points.

## Stage 2 — Seller business tools
11. Seller analytics.
12. Inventory alerts and stock controls.
13. Bulk product upload with validation and moderation.
14. Seller discount codes with checkout-side validation.
15. Abandoned-cart reminders with opt-out and frequency limits.

## Stage 3 — Platform ecosystem
16. Delivery partner network and order tracking.
17. Global marketplace localization; international payment methods only after supported gateways and currency settlement are configured.
18. Image-based product search, with a safe fallback to text search.
19. Protection Centre for returns, disputes, reports and support.
20. Market Intelligence dashboards using aggregated, privacy-safe data.

## Release gates
- Build and TypeScript checks pass.
- Firestore rules and API authorization reviewed for every new collection/action.
- Payment, stock reservation, refunds and rewards are server-authoritative.
- Mobile layouts and slow-network behavior tested.
- Deployments are reported as live only after Vercel reports Ready for the matching commit.

## Important safeguards
- Never trust client-submitted prices, reward balances, auction bids, delivery status or campaign activation.
- Do not expose private buyer or seller information in Discover, analytics or public storefronts.
- Do not launch international checkout until the payment and settlement path supports the selected country/currency.
- Every sponsored placement is labelled and can be hidden/reported.
