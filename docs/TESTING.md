# Testing Plan & Evidence

## Automated checks completed in this workspace

| Check | Result |
|---|---|
| `npm test` | 27 tests passed: prayer/product, auth helpers, 9 server-session security tests and 7 validation/security tests |
| `npx tsc --noEmit` | Passed after the web-only/no-QR refactor |
| `npm run build` | Production build passed with 27 static pages, sitemap, robots, canonical mosque metadata and no stale `(dashboard)` route |
| `functions` TypeScript/build | Passed; imports narrowed to Sheets/Drive modules to avoid loading the full Google API type graph |
| Brand SVG → PNG | Passed |
| Firestore Emulator rules | 25/25 checks passed in the authentication revision. Re-run after final QR rule removal |
| Callable authorization unit checks | 8/8 role/approval checks passed |
| HTTP/UI boundary checks | Email/Google/reset UI present; no OTP UI; `/admin` and protected Zimmedar routes fail closed without server verification; forged cookies/tokens rejected |

## Advanced engineering checks

- [x] Zod validates session payloads, Firestore public documents and environment values.
- [x] Session APIs reject malformed JSON, non-JSON content, oversized bodies and browser cross-origin writes.
- [x] Production responses include HSTS, COOP, `nosniff`, referrer, permissions and private-route indexing controls.
- [x] Public mosque reads reject malformed records instead of rendering unsafe/incomplete data.
- [x] Calculated fallback schedules use the requested Moradabad date, not the server's UTC date.
- [x] Past events and expired announcements are excluded from visitor surfaces.
- [x] `sitemap.xml`, `robots.txt`, canonical URLs, OpenGraph/Twitter metadata and mosque JSON-LD are generated.
- [x] Route-level loading, error and not-found states are present.

## Scope assertions

- No native/mobile project or Flutter/Android build configuration exists in the repository.
- No QR scanner, QR renderer, managed QR token, QR callable, QR Firestore rule or QR analytics event remains.
- Web advertising uses AdSense only. No AdMob or app-store advertising workflow remains.
- No Firebase Storage or mosque media/document upload is enabled.

## Critical end-to-end workflows

### Visitor

- [x] Directory search/filter and map marker interactions implemented.
- [x] Favourite mosque stored locally.
- [x] Next Azaan/Jamaat countdown and monthly calculated timetable implemented.
- [x] Offline timetable IndexedDB cache and PWA service worker implemented.
- [ ] Live offline test on target browsers/devices.
- [ ] Web push delivery test with real VAPID and permission.

### Zimmedar

- [x] Registration fields and declaration.
- [x] Firebase Email/Password and Google sign-in flows with private request creation.
- [x] Pending queue and independent approval callable.
- [x] Restricted dashboard and assigned-mosque callable updates.
- [x] Old/new timing logs and audit records.
- [x] Events and announcements with FCM web topics.
- [ ] Live email verification, Google popup, password reset and provider error tests in the target Firebase project.
- [ ] Suspension/revocation with a real signed-in session; emulated rules and server-session checks passed, live Auth test pending.
- [ ] Annual verification and transfer test.

### Super Admin

- [x] All requested modules present with functional preview state.
- [x] Approval/rejection/evidence decisions wired to callable.
- [x] Manual prayer correction and restore path.
- [x] Global search across mosques/requests.
- [x] Notification composition, web ad controls and reporting.
- [x] Audit CSV export.
- [ ] Verify live reads/writes after Firebase credentials are added.

### Security rules tests to run in Emulator Suite

- [x] Visitor cannot read private `users` or `zimmedar_requests` lists.
- [x] Applicant can create only their own pending request with matching verified email.
- [x] Zimmedar cannot update another mosque's schedule or events.
- [ ] Suspended/revoked account cannot use callables.
- [x] Super Admin claim cannot be set from client data.
- [ ] Public cannot read `visitor_tokens`, `integration_settings` or sync logs.
- [ ] Removed QR collection remains inaccessible even to signed-in clients.

### Deployment / tracing regression

- [x] Clean production build after deleting `.next`.
- [x] `src/app/admin/(dashboard)` no longer exists.
- [x] Only canonical `/admin` and `/admin/login` admin page routes are emitted.
- [x] Generated client-reference manifests under `.next/server/app` are consistent with emitted routes.
- [ ] Vercel preview and production deployment verification after push.

### External integrations

- [ ] Google Sheets: all 11 masters and one mosque workbook created.
- [ ] Sheets retry and duplicate-prevention test.
- [ ] FCM foreground/background test on supported web browsers.
- [ ] AdSense approved ID, consent, placement and no-ad private portals.
- [ ] Vercel production domain and Firebase authorised domain.

## Manual calculation cross-check

The test suite compares Moradabad's Karachi/Hanafi output against Adhan for 9 December and 21 June 2026. Before launch, compare a full month against trusted local mosque schedules and document any local adjustments. Calculated times must never be labelled mosque-verified.
