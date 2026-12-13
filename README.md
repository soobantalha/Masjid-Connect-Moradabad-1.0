# Masjid Connect Moradabad

**Connecting Mosques. Connecting Communities.**  
A **web-only**, mobile-responsive platform for verified mosque information, calculated and mosque-verified prayer timings, community events, announcements and responsible notifications. It includes the public visitor website/PWA, Mosque Manager portal, private Super Admin dashboard, shared Firebase backend, Firestore security rules, Cloud Functions and Google Sheets reporting. It is designed for Moradabad first and city-scoped expansion later.

> **Scope:** there is no native/mobile application and no QR scanner, QR-code or QR-token system. No Firebase Storage or mosque media/document uploads are included.
>
> **Current environment status:** demo mode has been removed. Firebase must be configured before public records, authentication or privileged workflows operate. Firebase, Vercel, GitHub, Google Sheets and AdSense are **not connected or deployed from this workspace** because external credentials were not supplied. See `DEVELOPMENT_PROGRESS.md` for exact status.

The public experience now has separate **Landing** (`/`), **Prayer companion** (`/home`) and **Explorer** (`/explore`) pages. The old `/zimmedar/*` URLs redirect to the English `/manager/*` routes, and the former `/api/zimmedar/*` endpoints remain available through rewrites for compatibility.

Visitor entry requires a name once (no password or full registration). Name and favourite-mosque changes are written directly to the restricted Google Sheets visitor worksheet, with a local browser copy for offline resilience; Firestore visitor profiles are not created. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_URL` to the new private workbook and, optionally, `GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL` for a separate visitor workbook. Legacy ID variables remain supported.

## Product surfaces

| Surface | Path/project | Purpose |
|---|---|---|
| Visitor website & PWA | `src/app/` | Directory, map, calculated and mosque-verified timings, events, announcements, offline cache and local preferences |
| Mosque Manager portal | `src/app/zimmedar/` | Email/password and Google sign-in, email verification, assigned-mosque management |
| Super Admin | `src/app/admin/` | Verification, mosque/prayer/event/notification/reporting/ad/security/settings modules |
| Firebase backend | `functions/`, `firestore.rules`, `src/app/api/` | Audited same-origin privileged operations, FCM web push, reliability jobs and Sheets sync |
| Brand | `public/brand/` | Original SVG/PNG logo family, app icons and brand guidelines |

## Architecture

```text
Next.js visitor / Mosque Manager / Super Admin
                  |
          Firebase Auth (web)
                  |
       Firestore · FCM · Cloud Functions
                  |             |
           Google Sheets     Web push topics
           (server only)     city/mosque
```

- Visitor profiles, mosque directory reporting, manager reporting and operational dashboards use the restricted Google Sheets workbook directly; Firestore remains limited to authentication, roles, schedules and transactional records.
- Public reads contain only public fields. Private Mosque Manager contact records are restricted.
- Roles are server-issued custom claims. A frontend role field is never trusted.
- V1.0 has no mobile app, QR system, Firebase Storage, or document/image uploads.
- Runtime Zod validation guards public records and privileged session payloads; APIs reject oversized, malformed and cross-origin requests.
- SEO includes canonical mosque metadata, JSON-LD, `sitemap.xml` and `robots.txt`; private portals are `noindex`.
- Azaan calculations use Adhan (Karachi, Hanafi Asr, 18°/18°). Mosque Jamaat times are separate and manually published.

## Quick start — website

Requires Node.js 20+.

```bash
cp .env.example .env.local
npm ci
npm run dev
```

Open `http://localhost:3000`. Add Firebase values before expecting public records or authentication. Without them, the app shows a configuration-required notice and does not display sample mosques.

Useful commands:

```bash
npm test              # Vitest product tests
npx tsc --noEmit      # TypeScript validation
npm run build         # Production Next.js build
npm run brand:png     # Export brand PNG assets
```

## Quick start — Firebase emulators

```bash
cd functions && npm ci && npm run build
cd ..
firebase login
firebase use --add
firebase emulators:start
```

The web app does not currently auto-connect to emulators; add explicit emulator connection code during local integration testing. Deploy only after reviewing `firebase.json`, rules and environment values.

## Environment variables

Copy `.env.example`. Only `NEXT_PUBLIC_*` values are exposed to the browser. `FIREBASE_SERVICE_ACCOUNT_JSON`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_APPLICATION_CREDENTIALS`, `ADSENSE_PUBLISHER_ID` and bootstrap variables are server-only.

Use separate Firebase projects and Vercel environments for development and production. Never commit `.env.local` or service-account files.

### Super Admin server verification

When Firebase is configured, `/admin` is protected by a server-verified HttpOnly session cookie. Set `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_JSON` (complete service-account JSON) in the **server-only** Vercel environment. `GOOGLE_SERVICE_ACCOUNT_JSON` is also accepted. If these values are absent, `/admin` fails closed instead of relying on a client-only role check. Create the initial admin with `npm --prefix functions run bootstrap-admin`; there is no public admin registration.

## Testing status

- Web unit tests: **27 passing** across 4 test files, including runtime payload, origin, cookie and date-validation tests.
- Next.js production build: **passes**.
- Cloud Functions TypeScript check: **passes**.
- Live email/Google authentication, password reset, FCM delivery, Sheets sync, AdSense, Firebase rules deployment and Vercel production deployment: **require credentials and must be tested in the target projects**.

## Documentation

- `docs/FIREBASE_SETUP.md` — Auth, Firestore, Functions, web FCM and owner bootstrap.
- `docs/DATABASE.md` — collections, relationships and access model.
- `docs/GOOGLE_SHEETS.md` — service account, workbook automation and retries.
- `docs/SECURITY.md` — roles, rules, privacy and operational controls.
- `docs/DEPLOYMENT.md` — GitHub, Vercel and Firebase.
- `docs/TESTING.md` — workflow checklist and evidence required.
- `public/brand/BRAND_GUIDELINES.md` — identity system.
