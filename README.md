# SUNNET

**BUY. SELL. ADVERTISE. GROW.**

A Nigeria-first marketplace designed for international expansion.

## Confirmed product decisions
- Nigeria-first launch, with international-ready architecture.
- All major marketplace categories planned for initial availability.
- Build the complete platform, test it, then release capabilities in stages.
- The supplied SUNNET HTML remains the design source of truth. Preserve its layout, copy, visual effects, typography and brand palette; add shopping convenience without copying another marketplace's identity.
- Incorporate the user's exact geometric network logo when supplied. Do not invent a replacement official logo.

## Technology
- React + TypeScript + Vite
- Firebase Authentication, Firestore and Storage
- Gemini AI through server-only Vercel functions
- Three.js for selected interactive 3D experiences
- Flutterwave payments
- Vercel hosting after development and testing

## Local development
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. The SUNNET Firebase web configuration is currently wired into the client; environment variables in `.env.local` can override it.
4. Run `npm run dev`.

## Security baseline
Firestore and Storage rules intentionally deny all access until feature-specific ownership and role checks are implemented. Never put Gemini secrets or payment secret keys in VITE-prefixed variables.

## Current status
The React/Vite/TypeScript scaffold, SUNNET homepage shell, Firebase client connection, email/password authentication flow, category registry, active-listing query service and initial Firestore index are committed. Firebase rules still deny all access until feature-specific security rules are implemented. Payment flows, moderation, seller operations, admin tools and end-to-end tests remain in development.

## Secure administration and moderation

The moderation API is server-side and uses Firebase Admin SDK. It does not trust a role or admin flag supplied by the browser.

Before enabling moderation in a Vercel deployment:

1. Create the initial administrator account in the SUNNET Firebase Authentication project and verify its email.
2. Copy that account's Firebase Authentication **UID**. Set it as the server-only Vercel environment variable `SUNNET_ADMIN_UID`.
3. In Firebase Console, create a service account for the same Firebase project. Store the complete service-account JSON securely as the server-only Vercel environment variable `FIREBASE_SERVICE_ACCOUNT_JSON`. Never add this JSON to GitHub or any `VITE_*` variable.
4. Redeploy after adding the variables.

The signed-in account matching `SUNNET_ADMIN_UID` can open the moderation queue in the account area. The API verifies the Firebase ID token on every request and uses the Admin SDK to approve/reject seller applications and product listings. Other signed-in accounts cannot use these endpoints.

The admin queue is available at `/api/admin/queue`; moderation actions are sent to `/api/admin/moderate`. These endpoints require the server environment variables above and are not active until configured.

## Vercel Git deployment
The `main` branch of `Harshy4x-dev/SUNNET-` is connected to the `sunnet-rebuild` Vercel project. New commits pushed to `main` should automatically start a production deployment through Vercel's Git integration.
