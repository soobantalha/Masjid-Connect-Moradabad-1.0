# Google Sign-in Fix

## Root cause found on the live deployment

The browser console showed `Firebase Authentication is not configured` and the Google button was disabled. Vercel had the values at server render time, but the client bundle evaluated Firebase configuration from the whole `process.env` object. Next.js does not expose that object to browser code, so `isFirebaseConfigured` became `false` after hydration. This also caused React hydration error #418.

The fix reads each `NEXT_PUBLIC_*` variable through a direct property access, which Next.js safely inlines into the browser bundle. No secret or service-account value is exposed.

Related fixes included:

- `manifest.webmanifest` returned `{}` because the route returned a `Response` instead of a manifest object.
- The service worker cloned response bodies inside an asynchronous cache callback, causing `Response body is already used`. Cache version `mcm-shell-v2` uses synchronous cloning and excludes authentication routes.
- Optional visitor analytics is now off unless `NEXT_PUBLIC_ENABLE_VISITOR_ANALYTICS=true`. This prevents failed `recordVisitorEvent` CORS requests before Cloud Functions are deployed. Enable it only after the Functions deployment is live.
- Added the standards-based `mobile-web-app-capable` meta tag and removed the unsupported `notifications` Permissions-Policy token.

## Apply

Copy these files over the project root while preserving their paths, then commit and push:

- `src/lib/env.ts`
- `src/app/manifest.ts`
- `public/sw.js`
- `tests/env.test.ts`
- `docs/GOOGLE_AUTH_FIX.md`
- `DEVELOPMENT_PROGRESS.md`

Vercel must create a **fresh deployment after the push**. Environment-variable changes alone do not update the existing client bundle.

## Clear the old browser worker once

After the new deployment is live:

1. Open Chrome DevTools → **Application → Service Workers** and unregister the old worker.
2. Open **Application → Storage → Clear site data**.
3. Close the site tab, reopen it and sign in again.

The new worker uses cache `mcm-shell-v2`; the old `mcm-shell-v1` cache is deleted on activation.

After Google sign-in, console warnings about `window.closed` can be emitted by the browser while Firebase monitors the popup. They do not mean authentication failed. Keep the secure `same-origin-allow-popups` COOP policy. If the popup closes and the account status appears, continue with registration or approval; do not disable COOP to silence the warning.

## Verify

- `/manifest.webmanifest` contains the application manifest, not `{}`.
- `/zimmedar/login` no longer shows `Firebase Authentication is not configured` when all four required public values exist.
- The Google button is enabled and opens the Google account popup.
- React error #418 and the service-worker clone error disappear.

Firebase Console still needs Google provider enabled and the Vercel domain listed under Authentication → Authorized domains. A successful Google sign-in does not itself grant Zimmedar access; registration and Super Admin approval remain mandatory. The server session additionally needs `FIREBASE_SERVICE_ACCOUNT_JSON` in Vercel.
