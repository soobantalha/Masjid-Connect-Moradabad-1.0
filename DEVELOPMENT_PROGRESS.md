# Development Progress — Masjid Connect Moradabad V1.0

**Product:** Masjid Connect Moradabad  
**Company:** Sooban Talha Technologies  
**Last updated:** 2026-12-09

## Current status

The product is now a **web-only, feature-rich responsive application with no native/mobile app, no QR system and no demo mode**. The public website/PWA, Zimmedar portal, Super Admin modules, Firebase backend source, Firestore rules/indexes, Google Sheets automation and web push source are implemented. The mobile Flutter project, QR scanner/code/token flows, QR Firestore rules/indexes/callables, mobile ad controls and Android-only documentation have been removed.

The Zimmedar authentication revision remains complete in source: mobile-number OTP login has been removed in favour of Firebase Email/Password and Google Sign-In, with email verification, password reset and manual Super Admin approval. Protected Zimmedar and Super Admin routes use server-side session verification.

A Vercel tracing failure for `.next/server/app/admin/(dashboard)/page_client-reference-manifest.js` was traced to an obsolete empty `src/app/admin/(dashboard)` route-group directory containing only a stale layout. It was removed; `/admin` now has one canonical server-protected `src/app/admin/page.tsx`, with no duplicate route group or client-reference manifest mismatch.

External integrations are not operational until the owner configures and deploys them. Live provider, Firestore deployment, Functions, Sheets and Vercel tests remain credential-dependent. Authentication/Firestore can use Spark, but Cloud Functions cannot be newly deployed on Spark; the no-billing constraint therefore blocks live callable approval/status/scheduled/Sheets Functions until a Spark-compatible server backend is implemented or the owner approves a plan change.

## Completed

- Original brand assets, app icons, responsive visitor website/PWA, directory/map, favourites, calculated and verified schedules, monthly/Hijri views, events, announcements, offline cache and notification preferences.
- Production-only Firebase behaviour: sample mosques, sample schedules, demo admin records, demo query flags and all design-preview entry points have been removed. Missing Firebase configuration now shows an explicit setup notice and privileged routes fail closed.
- Zimmedar Email/Password registration and login, Google Sign-In, email verification, resend verification and Forgot Password.
- Private mosque verification request with one request per authenticated user, verified-email enforcement and mandatory Super Admin approval.
- Zimmedar dashboard access only for active approved accounts whose verified email, server custom claims and private user record all match.
- Server-side `/api/zimmedar/session` and `/api/admin/session` handlers using Firebase Admin SDK, HttpOnly session cookies and current-user checks.
- Server-protected `/zimmedar/dashboard` and `/admin` routes. Missing Admin SDK credentials fail closed; forged cookies/ID tokens and non-admin/pending/cross-mosque accounts are denied.
- Super Admin verification, mosque, prayer, event, notification, reporting, web advertising and settings modules.
- Cloud Functions, RBAC custom claims, audit logs, FCM web topics, reliability monitoring and device reminders. Callable authorization requires verified email, active account status and matching mosque claims.
- Google Sheets master/per-mosque synchronization source, Apps Script bootstrap and Firestore bootstrap scripts.
- GitHub Actions CI for web and Functions.
- Removal of all mobile/Flutter source and all QR scanner, managed-token, QR analytics and QR admin/public UI.

## Connected integrations

None. No Firebase, Google Cloud, Vercel, GitHub remote or AdSense credentials have been supplied or tested in this environment. The user reports that Firebase Email/Password and Google providers are enabled; this has not been independently verified.

## Credential-dependent integrations

- Firebase Email/Password and Google provider configuration, authorised domains, email templates and live auth tests.
- `FIREBASE_PROJECT_ID` and server-only `FIREBASE_SERVICE_ACCOUNT_JSON` (or `GOOGLE_SERVICE_ACCOUNT_JSON`) in Vercel/local server environment for privileged session verification.
- Firestore deployment, indexes and live rules tests.
- Cloud Functions deployment and live approval/suspension tests. Firebase currently requires Blaze for Functions deployment, so this is not available on the required Spark-only/no-billing constraint.
- FCM web delivery and VAPID configuration.
- Google Sheets/Drive APIs and service-account/runtime identity.
- Vercel deployment and production domain.
- AdSense approval, consent and production ad units.

## Validation evidence

- `npm test`: **34/34 passed** across 7 test files.
- `npx tsc --noEmit`: **passed**.
- `npm run build`: **passed** after demo removal and the browser Firebase env fix; 23 static pages plus dynamic admin, Zimmedar and session routes, sitemap, robots and a valid manifest were emitted. Local Chromium verification confirmed the Google button is enabled, a popup opens, and no React hydration error occurs.
- `npm --prefix functions run lint`: **passed**.
- `npm --prefix functions run build`: **passed**.
- Firestore Emulator authorization suite from the authentication revision: **25/25 passed**. Re-run is required after removing the QR collection rules.
- Callable authorization checks from the authentication revision: **8/8 passed**.
- HTTP/UI boundary checks: **passed** for email/Google/password-reset UI, absence of OTP UI, fail-closed `/admin` and `/zimmedar/dashboard`, forged cookie/token denial and production-only configuration states.
- Live Google sign-in diagnosis: **fixed in source**. The browser read an empty Firebase configuration because `process.env` was passed as a whole object, disabling the Google button after hydration. Direct `NEXT_PUBLIC_*` reads now keep browser/server configuration consistent. Regression coverage verifies configured and missing-value states.

## Advanced engineering pass

- Centralized environment, public-record and session-payload validation with Zod.
- Hardened session APIs with content-type, body-size, same-origin and strict-schema checks.
- Added secure HttpOnly cookie options, safer Admin credential parsing and non-leaking auth errors.
- Added timeout-bounded Firestore REST reads, malformed-document rejection, active/verified filtering, expired-announcement filtering and upcoming-event filtering.
- Fixed calculated schedule fallback to use the requested Moradabad date rather than UTC/server date.
- Added HSTS/COOP/nosniff/private-route indexing controls, sitemap, robots, canonical metadata, mosque JSON-LD and route loading/error/not-found states.
- Removed the remaining Android FCM payload from web-only Cloud Functions.

- Production-only Firebase correction: `NEXT_PUBLIC_ENABLE_DEMO_MODE` is no longer read or documented; missing Firebase configuration no longer produces sample records.

## Known issues / recent fixes

- Fixed the deployed Google button being disabled: browser bundles now receive direct public Firebase variable values instead of an empty `process.env` object.
- Fixed `manifest.webmanifest` returning `{}` and service-worker `Response body is already used` errors.
- Removed production console noise from undeployed visitor-analytics callables, the deprecated Apple-only web-app meta and unsupported Permissions-Policy token. Analytics is now explicitly opt-in after Cloud Functions deployment.
- Added a verified Next.js server route for Zimmedar approval, rejection, evidence requests and suspension. Registration now writes its request/profile atomically and surfaces permission-denied or existing-request states instead of a generic failure. Core approval no longer depends on Cloud Functions/Blaze; it validates the Super Admin session, applicant email, request state, mosque assignment, claims, audit log and token revocation. Admin UI now reports server errors instead of only changing local state.

- Fixed Vercel final-tracing ENOENT for the obsolete `(dashboard)` route-group client-reference manifest by removing the stale route-group directory and keeping the canonical `/admin` page. Build tracing was not disabled and admin functionality was preserved.
- Removed mobile/Flutter and QR code as requested. No mobile or QR compatibility guarantee remains.
- Arena preview blank page was previously attributed to framing protection. `next.config.ts` allows embedded previews only in development or with explicit `ALLOW_EMBEDDED_PREVIEW=true`; normal production retains `SAMEORIGIN`.
- The stable local preview runs as a production build on port 3000.
- Live email/Google/password-reset delivery cannot be claimed until real Firebase configuration is supplied and tested.

## Next execution step

1. Review and commit the production-only Firebase, demo-removal and earlier web/security fixes on the existing `master` branch.
2. Create/push the private GitHub repository and import it into Vercel.
3. Add the public Firebase values and server-only Admin service-account variables to Vercel, then redeploy.
4. Deploy Firestore rules/indexes and Cloud Functions.
5. Optionally run the Google Sheets Apps Script bootstrap, then save its registry JSON and run `npm --prefix functions run bootstrap-firestore` with project confirmation.
6. Create and verify `soobantalhashamsi1@gmail.com` in Firebase Authentication, bootstrap it with `npm --prefix functions run bootstrap-admin`, sign out/in and test `/admin/login`.
7. Execute the live email/Google/password-reset/approval/suspension/Sheets/security checklist in `docs/TESTING.md`.
