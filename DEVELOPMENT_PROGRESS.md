# Development Progress — Masjid Connect Moradabad V1.0

**Product:** Masjid Connect Moradabad  
**Last updated:** 2026-12-09

> The first revision section below is the current architecture and verification state. Older sections are retained as historical implementation/deployment notes; where they describe optional visitor profiles or approval-before-Sheets writes, the newer section supersedes them.


## Email-link loop, Next Event overflow, OVT label and first-time demo repair (2026-12-09)

- Fixed the “A normal password sign-in cannot complete this step” loop reported after opening the secure email link. The verify page now sends Firebase’s one-time `oobCode` to a new same-origin server route, exchanges it with Identity Toolkit, verifies the resulting `emailLink` token and only then marks the login challenge verified. A stale password session in another tab can no longer supply the wrong provider. The password factor and single-use challenge rules remain server-enforced.
- Removed the visible **OVT** label from public/admin/manager copy; official public contact content and its private/public separation are unchanged. Internal API field names remain backward-compatible.
- Rebuilt the Next Event card’s responsive layout: mobile stacks the prayer details and live countdown, long Moradabad/location text wraps, the timer has a stable tabular layout, and “Time remaining” is localized. Bumped the service-worker shell cache to `mcm-shell-v4`.
- Guided demos no longer sit permanently on the home page. They appear once after the first visitor welcome and can be replayed from **Settings → Guided demos**; the manager dashboard’s demo shortcut opens the same tour.
- Verification: TypeScript and **115 tests across 25 files** pass, production build passes, and real-production Chromium checks cover the new responsive card and demo flow. Live Firebase inbox/delivery and the owner’s deployed browser session still require the deployed environment.

## Super Admin email verification and responsive sign-in repair (2026-12-09)

- The owner account now gets a clear recovery path when Firebase reports `emailVerified: false`: `/api/admin/session` returns `accountEmailVerificationRequired`, and `/admin/login` offers **Send account verification email** instead of stopping at a generic verified-account error. After that account-level verification, the separate per-session email-link challenge is sent.
- Email-link send failures are now caught in the sign-in flow, shown with actionable Firebase errors, and can be retried with **Resend verification email**. Added guidance for email-link provider, authorised-domain, API-key, quota, invalid/expired action-code and dynamic-link-domain failures. The server no longer claims an email was sent; delivery occurs in the browser through Firebase.
- Repaired mobile/desktop overflow hardening on `/admin/login` and `/admin/verify-device`: bounded grid/flex children, `min-w-0`, `max-w-full`, horizontal clipping, wrapped long email/error/notice text and full-width long buttons/fields. The email address and 48-character challenge remain readable without widening the viewport.
- Verification: TypeScript passed; all **111 tests across 24 files** passed; production Next.js build passed. Real-production Chromium checks at 320, 360, 375, 390, 430, 768 and 1280px found no horizontal overflow or page errors on both auth screens, including injected long-email/account-pending/device-pending states. Actual inbox delivery remains owner-Firebase dependent; see `docs/ADMIN_SECURITY.md` for the required provider/domain/account checks.

## Founder, public-contact and high-contrast public UI (2026-12-13)

- Rebuilt the About founder section around **Sooban Talha, Founder of Sooban Talha Technologies**, with a clearer personal message, three operating principles and a link to the company. The public wording keeps Azaan/Jamaat, calculated/verified and public/private distinctions explicit.
- Mosque cards now use a high-contrast emerald/champagne header, monogram, verification badge, clear locality, prominent official public contact and full-width actions. Mosque detail pages always explain the official public contact area; when no public number is published they say so instead of exposing private manager/verification numbers.
- The home **Next Event** now explicitly names Moradabad Namaz and shows the next obligatory Namaz start time (Sunrise excluded). The former Azaan/Jamaat-style quick card is the latest city event and is absent when no current/upcoming city event exists. Added a practical public-contact announcement-style card and linked the user/manager guided demos to their real screens.
- Daily Schedule continues to resolve the visitor’s saved favourite first, then falls back to the highest-ranked valid mosque-published/complete/recent schedule. Settings no longer presents a failing push button when no VAPID key is deployed.
- Apps Script setup now creates/unhides all 24 workbook tabs, formats them, sets `Asia/Kolkata`, converts legacy ISO timestamps to IST and reports the resulting tab count. `verifyMasjidConnectWorkbook()` and **Normalise timestamps to IST** are available from the workbook menu.
- Public Urdu/Arabic phrase coverage was extended for the new copy. TypeScript, all 111 tests, `Code.gs` syntax validation and the production Next.js build pass in this workspace. Live owner-side workbook/deployment checks remain: no live Sheets, Vercel, email or Play action was performed here.

## Direct-Sheets visitor repair and premium workbook (2026-12-13)

- Fixed the visitor-profile write payload: trusted hyperlinks are serialized as plain `USER_ENTERED` strings, never `{ formula: ... }` structs. Raw visitor-controlled formula text is still neutralized, including text beginning with `=HYPERLINK(`.
- Visitor name/favourite/locale writes now preserve visit count, last visit, most-opened tab, last viewed mosque and tab summary during reconciliation. Changing a favourite mosque no longer retains the previous mosque's name; the server can resolve the new name from the master mosque directory.
- Visitor-facing screens no longer expose Sheets/synchronization health. Public registration responses also omit integration status; sync details remain in authorised admin/manager surfaces and in the privacy-policy storage disclosure.
- Added `google-apps-script/Code.gs` for the new workbook: professional canonical datasets plus live `Visitors & Users`, `Masjids` and `Manager Directory` views, KPI cards, native charts, visitor/manager/activity reports, navigation and a protected layout marker that server reconciliation does not overwrite.
- Added `/api/admin/sheets/insights`, a Super-Admin-only dashboard source that reads visitors, managers and mosques directly from Google Sheets rather than Firestore.
- Super Admin continues to require password sign-in plus a fresh email challenge for every session and a second server-side password confirmation before the HttpOnly cookie is issued.
- Branding assets no longer carry company-brand text; the About page contains the requested founder message from **Sooban Talha**.
- Validation: TypeScript, targeted Sheets/auth/registration tests, and the production Next.js build passed. Live workbook writes, email delivery, deployed auth and external integrations still require owner credentials and device/browser verification.

## Current status

The product is a **feature-rich responsive web application/PWA with a Trusted Web Activity Android shell**, no separately maintained native content, no QR system and no demo mode. The public website/PWA, Zimmedar portal, Super Admin modules, Firebase backend source, Firestore rules/indexes, Google Sheets automation and web push source are implemented. The mobile Flutter project, QR scanner/code/token flows, QR Firestore rules/indexes/callables, mobile ad controls and Android-only documentation have been removed.

The Zimmedar authentication revision remains complete in source: mobile-number OTP login has been removed in favour of Firebase Email/Password and Google Sign-In, with email verification, password reset and manual Super Admin approval. Protected Zimmedar and Super Admin routes use server-side session verification.

A Vercel tracing failure for `.next/server/app/admin/(dashboard)/page_client-reference-manifest.js` was traced to an obsolete empty `src/app/admin/(dashboard)` route-group directory containing only a stale layout. It was removed; `/admin` now has one canonical server-protected `src/app/admin/page.tsx`, with no duplicate route group or client-reference manifest mismatch.

External integrations are not operational until the owner configures and deploys them. Live provider, Firestore deployment, Functions, Sheets and Vercel tests remain credential-dependent. Authentication/Firestore can use Spark, but Cloud Functions cannot be newly deployed on Spark; the no-billing constraint therefore blocks live callable approval/status/scheduled/Sheets Functions until a Spark-compatible server backend is implemented or the owner approves a plan change.

## Android Trusted Web Activity packaging (2026-12-12)

- **Approved approach:** prepared a Bubblewrap/TWA Android project at `/home/user/masjid-connect-android`. The app loads `https://masjidconnectmbd.vercel.app/home`; normal website deployments therefore appear in the app without rebuilding it. Package `xyz.soobantalhatech.masjidconnect`, app name **Masjid Connect Moradabad**, launcher label **Masjid MBD**, version `1.0.0` (code 1), minimum API 24, target API 36.
- **Artifacts:** signed test APK and signed Play Store AAB are under `/home/user/masjid-connect-android/releases/1.0.0/`. The AAB passed `bundletool validate`; the APK passed `apksigner verify` (v2/v3); AndroidX browser-helper and TWA classes were confirmed in the DEX. The generated Android project, store listing copy, feature graphic, adaptive icon resources and deployment/test documentation are included in the Android source archive.
- **Web/PWA changes:** added `public/.well-known/assetlinks.json`, `src/app/manifest.ts` app ID and maskable icon, `public/brand/mcm-icon-maskable-512.png`, explicit JSON/cache headers for the well-known file, and `docs/ANDROID_TWA.md`.
- **Signing:** generated an upload keystore and private credentials. These must remain under owner control and are deliberately excluded from the shareable Android source archive. The upload certificate SHA-256 is `06:96:D1:4D:26:5F:A2:BF:98:02:20:28:C0:65:51:18:41:C2:8A:4C:99:C9:F3:B7:F1:32:44:0B:55:DF:11:C4`.
- **Important release requirement:** the website changes are built but not deployed. Live `/.well-known/assetlinks.json` still returns 404 until the owner deploys this source. After Play Console re-signs the AAB, the Play app-signing SHA-256 must also be added to that JSON file.
- **Verification limits:** no physical Android device, emulator, Play Console, or live deployed TWA was available. Full-screen verification, Android back/external links, geolocation, offline behaviour, notifications and an end-to-end deployed web-change test remain required before production rollout.
- **Verification rerun:** 92/92 tests across 19 files, TypeScript and the Next.js production build passed. Local production checks returned 200 for public routes, `/manifest.webmanifest`, `/.well-known/assetlinks.json` (valid JSON with `application/json`), the maskable icon, `/ads.txt`, and legal/offline pages.

## Site correctness, Ramzan, automatic Maghrib and privacy audit (2026-12-11)

### Implemented and checked in source

- **Canonical/SEO correctness:** `robots.txt` now advertises the canonical host and sitemap, while admin, manager, legacy manager, API, settings and offline routes remain excluded. Production canonical/sitemap URLs can no longer fall back to `localhost`: the app prefers `NEXT_PUBLIC_SITE_URL`, then Vercel's production/deployment host, then the existing production domain. `/ramzan` and `/contact` are in the sitemap with practical frequencies/priorities, and private routes keep `noindex` headers.
- **Public branding and support:** About and Contact use **soobantalhatechnologies@gmail.com**, **Built for the community**, and **https://soobantalhatech.xyz**. Shared contact constants keep the footer, About and Contact consistent. The About privacy wording now accurately describes the restricted visitor Sheet.
- **Ramzan & Eid experience:** added the polished responsive `/ramzan` page, navigation/footer/mobile-dock/command-palette entries, metadata and sitemap entry. It includes a clearly labelled expected-date countdown, Sehri/Iftar/Taraweeh/Eid coming-soon features, an expected Ramzan timeline, an Eid namaz guide, Arabic calligraphy, moon-sighting caveats and links to existing verified services. Dates are planning estimates, not religious announcements.
- **Google Maps assistance:** manager registration, manager mosque editing and Super Admin mosque editing use the same location assistant. It explains how to share a Maps pin, accepts share links/coordinates, detects coordinates from full Maps URLs, offers a current-location capture with accuracy and permission handling, and provides a direction-pin preview. Map links are mirrored into the private Sheets records.
- **Timetable removal and persistent manual times:** no monthly-timetable UI remains. A verified manual publication is the persistent base schedule for future dates; Fajr, Sunrise, Dhuhr, Asr and Isha are not recalculated. **Maghrib is the explicit exception:** it is recalculated daily for Moradabad and its valid published Jamaat offset is preserved. Super Admin controls expose enable/pause, Jamaat-offset behaviour and a −15…+15 minute local adjustment with server validation and audit records.
- **Automatic Google Sheets coverage:** normal website entries save through their server routes without requiring a manual dashboard sync. This covers visitor profiles, manager applications/accounts/review status, team access and successful team sign-ins, mosque approvals/profile edits, prayer publications/corrections/restores, announcements/events/deletions, settings, notifications and manager activity. Account-recovery creation is also mirrored. Admin settings/automation responses report the actual `sheetsSynced` result. Full reconciliation remains available for setup, repairs and historical backfills.
- **Phone privacy:** the public mosque projection removes `phone` and `zimmedarId` before caching/rendering, the public mosque search API returns only ID/name/locality, and public pages contain no official/manager phone values. Authorised owner/team workspaces and restricted Sheets retain the operational contact details.
- **Super Admin usability:** Overview includes a complete role/permission matrix, owner operations, location/data-health indicators and Maghrib state. Team & Access provides delegated roles, custom permissions, suspend/restore/remove actions, invite copying, audited server enforcement and direct Sheets mirroring. Prayer monitoring now previews automatic Maghrib values without altering stored manual schedules.
- **Verification:** `npm test` passed **92/92 tests across 19 files**; `npx tsc --noEmit` passed; the production build passed. Local production checks returned 200 for public, Ramzan, legal, auth and admin-login routes, `/robots.txt`, `/sitemap.xml`, `/ads.txt` and `/app-ads.txt`; `/zimmedar/login` returned 307. Focused Chromium checks covered Ramzan navigation/content, Maps-link coordinate extraction, mobile navigation, Arabic RTL, dark mode and a 320px public/auth route set. No application page errors or horizontal overflow were recorded in those checks.
- **Still credential-dependent:** live Google Sheets writes, Gmail/FCM delivery, AdSense serving and the deployed production domain must be verified with real credentials, workbook sharing and DNS/environment configuration. Tests and local builds do not prove those external services are live.

## Premium “Noor” mobile GUI overhaul (2026-12-10)

### Implemented visual and interaction redesign

- Replaced the previous visual treatment with a coherent Apple iPhone-inspired design system: system/SF typography, a 16px reading base, stronger hierarchy, warm-neutral layered surfaces, deep mosque green and restrained champagne accents, larger radii, softer shadows and clear focus/press states.
- Added a safe-area-aware translucent mobile header and floating bottom tab navigation. Public phone pages now have thumb-friendly Home, Explore, Mosques, Events and Settings navigation without changing any route.
- Rebuilt the public experience across landing, home, directory/explore, mosque detail, events, settings, about, offline, legal and disclosure screens. Prayer countdowns, prayer-time rows, mosque cards, quick actions, announcements, event cards, forms, search/filter controls and footer links were all restyled with clearer text and usable touch targets.
- Added polished grouped-list, sheet and segmented-control primitives. The visitor-name entry and mobile navigation now behave as native-style bottom sheets with safe-area padding; the visitor save confirmation no longer disappears mid-save when preferences update.
- Updated Super Admin and Mosque Manager workspaces, sign-in/registration/device-verification screens, tables, navigation, search, status messages and forms for the same visual language while preserving their server-side authorization boundaries.
- Replaced the old Hindi/Urdu locale configuration with **English and Arabic** in the translation map, locale types, validation schema, Sheets parsing and prayer labels. Arabic now sets `lang=ar` and `dir=rtl`, uses Arabic-friendly system typography, and old saved Hindi/Urdu locale values migrate safely to English rather than breaking rendering.
- Preserved the removed home intro, visitor-name flow, Sheets-first data path, manager identity, Super Admin device verification and all existing routes. No Private Admin feature was restored and no unrelated product feature was added.

### Verification for this redesign

- `npm test`: **87/87 tests across 19 files passed**.
- `npx tsc --noEmit`: **passed**.
- `npm run build`: **passed**.
- Local production Chromium checks at 320, 375, 390, 430, 768 and 1280px found no page-level horizontal overflow on landing, home, directory, settings and manager registration. The full public/legal/authentication route set was also checked at 390px.
- Fresh visitor entry, save-and-continue, mobile menu, quick-search dialog, English → Arabic switching with `dir=rtl`, and dark mode were exercised in Chromium. No application JavaScript page errors were recorded in those checks.
- The production preview remains on port 3102. Live Google Sheets authorization/synchronization remains **not tested** because real credentials/workbook sharing are not available in this environment.

## Sheets-first data minimisation, manager identity and device security (2026-12-10)

### Implemented in source

- **Compulsory lightweight visitor entry:** the public entry dialog now requires a real name (minimum two characters) and cannot be dismissed anonymously. It reuses the local name on later visits, does not require email/password/phone/full registration, and does not ask signed-in Mosque Managers for their name again. Settings can edit the same name and favourite mosque.
- **Sheets-only visitor profiles:** `POST/DELETE /api/visitor-profile` writes and removes visitor rows directly through the server-side Google Sheets client. The route has no Firestore import or visitor-document write. `firestore.rules` now denies the legacy `visitor_profiles` collection entirely. Browser storage remains the offline copy; an in-flight/recent-write de-duplicator prevents the welcome dialog and preferences provider from writing the same row twice. Settings reports Google Sheets sync state honestly and supports forced retry/removal.
- **Firestore minimisation:** visitor profiles, public/mosque announcements, manager events and manager activity are Sheets-first and no longer require Firestore content documents. The redundant Sheets sync-queue write was removed from prayer publication. No browser `onSnapshot` listener is used. Firestore remains only for data that needs transactional/auth integrity: admin/manager identities and role checks, verification requests, the canonical mosque registry, prayer schedules/update history and security/audit records.
- **Permanent mosque directory:** the public approved-mosque snapshot now uses a versioned seven-day persistent cache plus a 60-minute in-process snapshot and immediate `mosques` tag/path invalidation after controlled admin/manager writes. A failed refresh falls back to the last successful non-empty snapshot. Public announcements/events are read from Sheets into short-lived caches; strict read errors preserve the previous cached snapshot instead of replacing it with an empty list.
- **Manager name everywhere:** `src/lib/manager-identity.ts` stores the verified manager profile returned by the existing server session. The manager dashboard, public header (desktop/mobile), landing greeting, `/home` greeting, account page and the manager’s own mosque page show the same name without another prompt. Signing out clears it.
- **Super Admin new-device email verification:** `/api/admin/session` now checks a stable browser device ID before issuing a Super Admin session cookie. A new device creates a 30-minute challenge and returns `deviceVerificationRequired`; the browser sends a Firebase verification email with a continue URL to `/admin/verify-device`. The server requires the verified Firebase user, matching UID, matching browser device, pending unexpired challenge and current admin identity before trusting that device. Existing sessions are cleared when a new login check begins. Trusted-device and challenge collections are server-only; team members are not subjected to the owner-device rule.
- **Expanded mosque registry details:** manager registration, the manager mosque editor, Super Admin mosque editor and approval review now handle Imam, Mutawalli, Maktab availability/details, Janazah availability, charpai availability/count and additional facilities. Approved values are copied into the canonical mosque record and direct Sheet sync while remaining optional for mosques where they do not apply.
- **Private Admin removed from the public/admin UI:** the old label/content is removed. Privacy and Terms now explain compulsory name-only visitor entry, the Sheets-only visitor store, no full visitor account, the manager/device security model and the legal basis/choices for the data collected.
- **Moderation preserved:** direct Sheets publication does not remove public-safety moderation, role checks or auditability. Verified managers can publish/archive their own announcements/events; Super Admin moderation actions continue to use the existing permission checks. Recording a manager submission in Sheets is not presented as a second approval step.

### Principal files changed in this revision

- Visitor/local-first: `src/components/visitor-welcome.tsx`, `src/components/visitor-greeting.tsx`, `src/lib/visitor-profile.ts`, `src/lib/preferences.tsx`, `src/app/api/visitor-profile/route.ts`, `src/app/settings/settings-client.tsx`.
- Manager identity: `src/lib/manager-identity.ts`, `src/lib/auth-client.ts`, `src/app/manager/dashboard/dashboard-guard.tsx`, `src/app/manager/dashboard/page.tsx`, `src/components/site-header.tsx`, `src/components/manager-identity-note.tsx`, `src/app/home/page.tsx`, `src/app/page.tsx`, `src/app/mosques/[id]/page.tsx`.
- Device security: `src/lib/admin-device.ts`, `src/lib/admin-device-client.ts`, `src/app/api/admin/session/route.ts`, `src/app/api/admin/device/verify/route.ts`, `src/app/admin/verify-device/page.tsx`, `src/app/admin/login/page.tsx`, `src/lib/schemas.ts`, `firestore.rules`.
- Mosque/form/Sheets data: `src/lib/google-sheets.ts`, `src/lib/server-data.ts`, `src/lib/revalidation.ts`, `src/app/manager/register/page.tsx`, `src/app/api/zimmedar/registration/route.ts`, `src/app/api/admin/zimmedar-actions/route.ts`, `src/app/admin/zimmedar-section.tsx`, `src/app/admin/management-sections.tsx`, `src/app/api/admin/publish/route.ts`.
- Legal/admin wording: `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/app/admin/system-sections.tsx`, `src/app/admin/admin-dashboard.tsx`, `src/components/notices.tsx`, `README.md`, `docs/GOOGLE_SHEETS.md`.

### Validation actually run for this revision

- `npm test`: **87/87 passed across 19 test files**.
- `npx tsc --noEmit`: **passed**.
- `NODE_OPTIONS=--max-old-space-size=1100 npm run build`: **passed**. The first build attempt was killed by the sandbox memory limit while four old preview servers were running; after stopping those old previews, the production build completed successfully. The build emitted the new `/admin/verify-device` and `/api/admin/device/verify` routes.
- Local production smoke on port **3102**: `/`, `/home`, `/explore`, `/mosques`, `/settings`, `/privacy`, `/terms`, `/admin/login`, `/admin/verify-device`, `/manager/login`, `/manager/register`, `/manager/dashboard`, `/api/public/mosques`, `/api/manager/session` and `/api/admin/session` returned **200**; `/zimmedar/login` returned **307**; unauthenticated method checks for `/api/visitor-profile` and `/api/admin/device/verify` returned **405** (GET is not implemented).
- The production build logged the expected local “Google Sheets not configured” messages while prerendering because live credentials are not present. It did not fail and did not perform a live synchronization.

### Deployment / spreadsheet state and remaining manual steps

- A local production preview for this revision is running on port **3102**. No production deployment or live domain parity is claimed.
- Source package: **`/home/user/masjid-connect-sheets-first-revision.zip`** (262 files, integrity-tested with `unzip -t`; excludes dependencies, build output, Git metadata, logs and environment secrets).
- Live Google Sheets authorization/synchronization remains **unverified**. Workbook **`1DyswFK2fwu8fO7leOibbOX7Pp0jabRnz8kkq1nHDuPY`** must be shared as **Editor** with **`firebase-adminsdk-fbsvc@namaz-timing-mbd.iam.gserviceaccount.com`**. If a separate visitor workbook is configured, share that workbook with the same Editor identity too.
- Set the real `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` (and optional `GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID`/`GOOGLE_SHEETS_USERS_SPREADSHEET_ID`), Google service-account credentials and Firebase server credentials in the deployment environment, then redeploy.
- After deployment, sign in as Super Admin on a fresh browser/device and confirm the verification email arrives, the device remains blocked until the link is opened, and the original sign-in can then complete. Confirm manager sign-in shows the registered name without a visitor prompt, publish announcement/event/profile changes, and confirm they appear directly in the intended worksheets without a second approval merely for the Sheet write.
- Use Super Admin → Google Sheets → **Synchronize now** after sharing, then inspect the master workbook and any separate visitor workbook. Do not treat the local build/test results as proof of live delivery.

## Premium expansion — landing, explorer, local-first profiles and professional Sheets (2026-12-10)

### Implemented in source

- **Separate public experiences:** `/` is the marketing/landing page, `/home` is the daily prayer companion, `/explore` is the search/map explorer, and `/mosques` remains the focused directory. Navigation, footer, sitemap, mobile dock and landing CTAs connect them.
- **Apple-like interaction layer:** glass/depth styling, restrained motion, page transitions, a Command/Ctrl+K search palette with live verified-mosque results, a mobile app-style dock, accessible keyboard/focus states, reduced-motion support, clickable mosque cards, and visible share/copy feedback.
- **English manager terminology:** browser routes are now `/manager/login`, `/manager/register` and `/manager/dashboard`; browser API calls use `/api/manager/*` and `/api/admin/manager-actions`. Old `/zimmedar/*` URLs redirect at runtime (`permanent: false`, HTTP 307) and old API paths remain available through rewrites. Internal role/claim/database IDs stay unchanged for backwards compatibility. No user-facing “Zimmedar” label remains.
- **Submitter identity and delegation:** registration requires the submitter’s mosque relationship and stores verified email, Auth provider, owner UID and optional Imam/Mutawalli names. Admin review surfaces show submitter identity, role, account ID and reviewer attribution. Delegated verifiers with `verify_mosques` can load and decide requests; server permission checks and audit logs enforce access.
- **Local-first visitor profiles (earlier revision):** `src/lib/visitor-profile.ts` centralises browser storage and explicit sync. This earlier optional/consent-based model is superseded by the compulsory name and Sheets-only visitor flow documented above.
- **Separate private visitor user sheet:** set `GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID` (or the alias `GOOGLE_SHEETS_USERS_SPREADSHEET_ID`) to a dedicated workbook. It receives the `Private Visitor Profiles` worksheet and its own dashboard. Without it, the existing master workbook uses the separate `Private Visitor Profiles` worksheet. Both workbooks require Editor sharing for the service-account email.
- **Professional Sheets output:** readable worksheet/tab names, human-readable headers, frozen formatted header rows, filters, widths, clear link styling, service notes in the dashboard, live Firestore metrics, internal worksheet navigation and external workbook links. Mosque, manager, verification and visitor rows include safe clickable public-profile, map and email actions. Formula injection from stored text remains escaped; only generated hyperlink cells become formulas.

### Validation in this revision

- `npm test`: **86/86 passed** across 19 test files.
- `npx tsc --noEmit`: **passed**.
- `npm run build`: **passed** with `/explore`, `/manager/*`, all existing APIs and the new search/mobile UI.
- Local production smoke checks: `/`, `/home`, `/explore`, `/mosques`, `/settings`, `/manager/login`, `/manager/register` returned 200; `/zimmedar/login` returned 307 to `/manager/login`; `/api/manager/session` and legacy `/api/zimmedar/session` both returned 200.
- Live Google Sheets writing, workbook sharing, authenticated admin/manager workflows and production deployment remain **credential-dependent and not yet verified**.

## Screenshot diagnosis — Google Sheets (2026-12-10)

The supplied screenshot shows two independent configuration problems:

1. **The Google Sheets API is disabled** in the Google Cloud project used by the service account. The new error message now includes the project ID and a direct Sheets API enablement link when available.
2. **`GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` contains a `script.google.com/macros/.../exec` Apps Script web-app address**, not a Google Sheets workbook ID or `docs.google.com/spreadsheets/d/...` URL. The server now rejects that configuration with an actionable 400 response instead of attempting every dataset write against an invalid workbook identifier. The admin status panel shows the same correction.

Both must be corrected in Vercel: replace the destination with the real spreadsheet URL/ID, enable the Sheets API, share the workbook with the service-account email as Editor, and redeploy. The Apps Script web-app URL must not be reused as the spreadsheet identifier.

## Deployment diagnosis and complete-package correction (2026-12-10)

The source in this workspace is not the code currently served by `https://masjidconnectmbd.vercel.app`.

- Live checks on 2026-12-10 returned **404** for `/api/admin/data`, `/api/admin/sheets/status`, and `/api/zimmedar/content`. `/api/admin/session` and `/api/zimmedar/session` returned `200` with `configured: true`, so Firebase Admin credentials are present but the new publishing/Sheets routes are absent from the deployment.
- The live home page still says **“No verified mosques are published yet.”** The old deployment uses unfiltered public collection reads, which production Firestore rules reject. The corrected source uses the Admin SDK for server reads and filtered public queries as a fallback.
- `masjid-connect-publishing-fix.zip` was incomplete. It omitted `src/lib/revalidation.ts`, `src/app/api/admin/data/route.ts`, `src/app/admin/admin-sections.tsx`, and `src/app/admin/admin-types.ts`, all required by the files it contained. Copying that archive alone cannot produce the tested application.
- Use **`masjid-connect-complete-repair.zip`** instead. It contains every file modified or added for the publishing, Sheets, public-read, evidence/reply, prayer-time, and mosque-profile repairs, preserving project-relative paths. Do not mix it with the older partial archive.

### Additional corrections in this pass

- The public home page now has dedicated city-wide and mosque announcement sections rather than only showing one “latest” item.
- Zimmedar announcements no longer create a misleading queued FCM notification record; they are public website announcements only.
- Zimmedar event/announcement archive and republish actions now show progress and surface network/server errors instead of failing silently.
- Google Sheets status now reports credential, destination, registry/log read errors and a `destinationConfigured` flag without hiding the underlying actionable state.
- Super Admin mosque edits now send explicit empty values for cleared optional fields so coordinates and other optional details can actually be removed.

## Latest repair — publishing, Google Sheets and mosque profile (2026-12-10)

### Confirmed root causes

- The browser still invoked Cloud Functions callables for Zimmedar announcements/events and Super Admin publishing. Live `publishAnnouncement`, `createMosqueEvent`, `syncGoogleSheets` and `updatePrayerTimes` endpoints returned **404**. Local source/builds do not deploy these functions.
- Public server data used **unfiltered Firestore collection reads**. Production security rules correctly reject those reads (`403 Missing or insufficient permissions`) because rules are not filters. The same filtered `mosques`, `announcements`, `mosque_events` and `global_events` queries return `200`. This also meant public pages could hide data even after a successful write.
- The Google Sheets UI called the same undeployed callable and had no honest same-origin configuration/status path.
- Approved Zimmedars had no API or UI for editing their assigned mosque profile.

### Implemented in this revision

- Same-origin verified publishing routes:
  - `POST/PATCH /api/zimmedar/announcements`
  - `POST/PATCH /api/zimmedar/events`
  - `GET/PATCH /api/zimmedar/mosque`
  - `GET /api/zimmedar/content`
  - `POST /api/admin/publish` for mosque CRUD, global events, mosque-event moderation/deletion, prayer corrections/restore, global/ad settings and notifications.
  - `GET /api/admin/sheets/status` and `POST /api/admin/sheets/sync`.
- Every privileged write derives the actor and mosque assignment from the verified HttpOnly server session. Browser-supplied mosque IDs are rejected/ignored, editable fields are allowlisted, and verification/active/ownership fields remain admin-only. Writes use Firestore transactions where appropriate and append audit, update-history and Sheets-queue records.
- Zimmedar announcements and events now persist before the UI reports success, appear in the management lists from server data, and can be archived/republished. Public pages read through the Admin SDK on the server (with filtered public REST fallback), then filter active/verified/published/unexpired records and revalidate every 60 seconds.
- The Zimmedar dashboard guard refreshes its server session through `/api/zimmedar/session`; portal data no longer depends on browser Firestore rules.
- New **Mosque profile** tab lets an approved Zimmedar edit name, address, locality, city, state, postal code, public phone, coordinates, Maps URL and facilities. The server requires the caller's UID to match the assigned mosque's `zimmedarId`.
- Google Sheets sync now runs in the Next.js server runtime using `GOOGLE_SERVICE_ACCOUNT_JSON` or `FIREBASE_SERVICE_ACCOUNT_JSON`. It supports `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` (single workbook with master tabs and mosque tabs) or the private per-master `integration_settings/google_sheets` registry. It writes real Firestore data, records per-master/per-mosque status and errors, prevents overlapping syncs, and never reports success when configuration, API access or writes fail.
- Super Admin notification sending now attempts real FCM delivery and records accepted/failed status instead of showing a fabricated sent state.

### Validation for this revision

- `npm test`: **69/69 passed** across 15 test files.
- `npx tsc --noEmit`: **passed**.
- `npm run build`: **passed**, including all new API routes and the mosque-profile UI.
- Live public-read diagnosis: unfiltered collection reads returned `403`; filtered public queries returned `200` and the real approved mosque. A temporary test of the new rules-safe fallback against the live public Firestore endpoint passed and returned the approved mosque. Live Cloud Functions callables returned `404`. Authenticated live publishing/Sheets actions still require the owner’s session and cannot be claimed until the new routes are deployed and exercised.

### Required Vercel configuration for Sheets

1. Enable **Google Sheets API** (and Drive API only if separate workbook creation is used) in the Google Cloud project.
2. Keep the complete service-account JSON in server-only `GOOGLE_SERVICE_ACCOUNT_JSON` or the existing `FIREBASE_SERVICE_ACCOUNT_JSON`.
3. Create a destination Google Sheet and share it with the service-account `client_email` as **Editor**.
4. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` to the workbook ID or full URL in Vercel, then redeploy. Alternatively, configure the private per-master registry through the existing Firestore bootstrap.
5. Open Super Admin → Google Sheets. The connection panel shows credential/destination status and each dataset’s real sync result or actionable error.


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

- `npm test`: **67/67 passed** across 15 test files for the latest complete publishing/Sheets/mosque-profile revision (earlier revisions: 65/65 and 53/53).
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
- Added verified Next.js server routes for Zimmedar registration, account status, review conversation, approval, suspension and prayer-time publication. Registration now creates the request and pending private profile atomically on the server, so a profile exists before approval and client Firestore write permission is no longer the registration bottleneck.
- Super Admin pre-approval messages and evidence requests are stored in the private request thread and mirrored to the applicant profile. The Zimmedar account shows the note/status and accepts replies while the request is pending or evidence-requested; a reply returns it to the pending review queue without granting dashboard access. Rejected/approved applicants cannot reopen a request through the reply route.
- Prayer updates no longer call the undeployed `updatePrayerTimes` callable. They use a same-origin verified route, eliminating the reported browser CORS dependency while preserving session, role, email, active-profile and mosque-isolation checks. The route writes the schedule, update history, audit log and Sheets queue atomically.
- Fixed account status precedence so a stale approved request cannot hide a suspended/revoked profile. Core approval still requires manual Super Admin review, verified email, matching claims and audit records; admin UI reports server errors instead of only changing local state.

- Fixed Vercel final-tracing ENOENT for the obsolete `(dashboard)` route-group client-reference manifest by removing the stale route-group directory and keeping the canonical `/admin` page. Build tracing was not disabled and admin functionality was preserved.
- Removed mobile/Flutter and QR code as requested. No mobile or QR compatibility guarantee remains.
- Arena preview blank page was previously attributed to framing protection. `next.config.ts` allows embedded previews only in development or with explicit `ALLOW_EMBEDDED_PREVIEW=true`; normal production retains `SAMEORIGIN`.
- The stable local preview runs as a production build on port 3000.
- Live email/Google/password-reset delivery cannot be claimed until real Firebase configuration is supplied and tested.

## Next execution step

1. Copy **all** files from `masjid-connect-complete-repair.zip` into `C:\Users\Sooban Talha\Desktop\STTNAMAZ`, preserving project-relative paths. Do not use the older incomplete `masjid-connect-publishing-fix.zip`. Run `npm ci`, `npm test`, `npx tsc --noEmit`, and `npm run build` in that repository before committing.
2. Commit and push every changed/new file to the GitHub repository connected to Vercel, then redeploy. Confirm the new routes exist instead of returning 404 (`/api/zimmedar/content`, `/api/zimmedar/mosque`, `/api/zimmedar/announcements`, `/api/zimmedar/events`, `/api/admin/data`, `/api/admin/publish`, `/api/admin/sheets/status`, `/api/admin/sheets/sync`). Unauthenticated API requests should return 401/403, not 404.
3. For Google Sheets, set `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID`, share the workbook with the service-account email, enable the Sheets API and redeploy. If using the existing per-master registry, verify `integration_settings/google_sheets` instead.
4. Sign in as the approved Zimmedar (sign out/in after approval to refresh claims), edit the mosque name/profile, publish an announcement and a mosque event, then verify they appear on the mosque page and events calendar after the short public-cache refresh.
5. Verify Super Admin global event, mosque, settings, ad-settings and notification actions; confirm notification delivery is reported only when FCM accepts it.
6. Run Google Sheets synchronization and confirm real tabs/rows and per-sheet statuses. If it reports an error, follow the displayed service-account sharing/API/destination instructions rather than treating it as success.
7. Re-test registration → evidence/reply → manual approval → sign-out/in → prayer-time publication. The prayer-time route was already observed with a real published schedule on 2026-12-10; re-check after deployment.

## Premium expansion deployment checklist

Use **`/home/user/masjid-connect-premium-expansion.zip`** (690 KB) for this revision. It contains the complete source tree, tests and configuration, excluding `node_modules`, `.next`, `functions/lib`, `.git`, logs and local secret environment files.

1. Deploy the complete latest source (not an older partial repair archive). Run `npm ci`, `npm test`, `npx tsc --noEmit` and `npm run build` before committing.
2. Confirm `/explore`, `/manager/login`, `/manager/register` and `/manager/dashboard` on the deployment. Confirm `/zimmedar/login` redirects to `/manager/login`, and `/api/manager/session` responds on the new English path.
3. Share the operational workbook with `firebase-adminsdk-fbsvc@namaz-timing-mbd.iam.gserviceaccount.com` as **Editor**. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` to the workbook ID or full Sheets URL. Retry **Synchronize now** and inspect any per-dataset error rather than assuming success.
4. For a physically separate private visitor user sheet, create a second workbook, share it with the same service account as **Editor**, set `GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID` (or `GOOGLE_SHEETS_USERS_SPREADSHEET_ID`) and redeploy. Leave it unset to use the separate visitor worksheet in the master workbook.
5. Add a delegated verifier under **Team & access**, sign in at `/admin/login` with that verified email, and test loading, evidence requests, notes and approval in **Manager verification**. Confirm the reviewer name appears on the request and audit record.
6. Register a test manager at `/manager/register`, leaving Imam and Mutawalli blank, and verify the application still submits with clear “Not provided” fields.
7. Save a visitor profile with private reporting off and verify no server call occurs. Then opt in, verify the local copy persists if the network fails, retry from Settings, and test removal of the optional server copy.
