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