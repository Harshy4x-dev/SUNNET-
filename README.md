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
3. Copy `.env.example` to `.env.local` and add Firebase web app configuration.
4. Run `npm run dev`.

## Security baseline
Firestore and Storage rules intentionally deny all access until feature-specific ownership and role checks are implemented. Never put Gemini secrets or payment secret keys in VITE-prefixed variables.

## Current status
The initial React/Vite/TypeScript scaffold and first SUNNET homepage shell have been committed. Firebase client initialization is environment-driven and safely remains inactive until configuration is supplied. The full authentication, marketplace data, payments, AI, seller operations, admin tools and end-to-end tests remain to be built.