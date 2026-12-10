# Deployment Guide

## Scope

This repository deploys the **web application and its Firebase backend only**. There is no mobile application, app-store release, mobile advertising or QR infrastructure to deploy.

## GitHub

```bash
git init
git add .
git commit -m "Build Masjid Connect Moradabad web V1.0"
git branch -M main
git remote add origin git@github.com:YOUR-ORG/masjid-connect-moradabad.git
git push -u origin main
```

Do not add secrets before committing. `.github/workflows/ci.yml` runs web tests/build and Functions type checking. The working deployment branch in this workspace is `master`.

## Vercel

1. Import the GitHub repository into Vercel.
2. Keep the project root at the repository root; Next.js is detected automatically.
3. Add the required public values: all `NEXT_PUBLIC_FIREBASE_*` values, `NEXT_PUBLIC_FIREBASE_VAPID_KEY` and `NEXT_PUBLIC_SITE_URL`. Demo mode is removed; Firebase must be configured before public records and authentication operate.
4. Add these **server-only** values in Vercel (never prefix them with `NEXT_PUBLIC_`):
   - `FIREBASE_PROJECT_ID`: the Firebase project ID.
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON as one line. `GOOGLE_SERVICE_ACCOUNT_JSON` is an accepted alternative.
   - `GOOGLE_APPLICATION_CREDENTIALS` only where a file path is available; Vercel normally uses the JSON variable.
   The Next.js server uses these values to verify Super Admin and approved Zimmedar sessions. Without them, `/admin` and `/zimmedar/dashboard` fail closed.
5. Use separate Vercel Preview and Production Firebase projects. Validate live Firebase reads and authentication before announcing the deployment.
6. Deploy and add the resulting domain to Firebase Authentication → Settings → Authorised domains.
7. Configure the production domain (for example `masjidconnectmoradabad.in`) and update `NEXT_PUBLIC_SITE_URL`.
8. Redeploy after changing any environment variable; Vercel does not apply new values to an existing deployment.

`vercel.json` selects the Mumbai (`bom1`) function region. Website deployment and Firebase deployment are separate.

### Avoiding stale route-group tracing failures

The `/admin` route must have exactly one implementation. Do not leave an empty or stale App Router route-group directory such as `src/app/admin/(dashboard)` after moving its page. A route-group directory containing only an old layout can make Next.js expect a client-reference manifest for a page that is no longer emitted, which fails Vercel's final tracing phase even when compilation succeeds. Keep the canonical server-protected implementation in `src/app/admin/page.tsx`; `src/app/admin/login/page.tsx` is the separate login route. Do not fix a manifest mismatch by disabling tracing.

## Firebase

Follow `docs/FIREBASE_SETUP.md`. Deploy Firestore rules/indexes and bootstrap Super Admin, then validate with real test users. Use the Firebase console to schedule Firestore exports/backups.

**Important plan constraint:** Cloud Functions for Firebase currently requires the Blaze plan for deployment. Spark can run Authentication and Firestore but cannot run newly deployed Functions. Under the project's no-paid-billing requirement, do not upgrade or add a payment method. The live callable approval/status workflows, scheduled jobs, privileged callable writes and callable Sheets sync must remain undeployed until a Spark-compatible server backend is implemented or the owner explicitly changes the plan constraint. The Next.js Admin SDK session routes and Firestore rules can still be tested without billing.

## Initial Super Admin login

1. In Firebase Authentication, create `soobantalhashamsi1@gmail.com` as the owner's Email/Password user and complete the email-verification link.
2. Create a Firebase service account with the minimum permissions needed for Admin SDK user management and Firestore access. Store the JSON locally outside Git.
3. From the repository root, run:

```bash
GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/service-account.json \
SUPER_ADMIN_EMAIL=soobantalhashamsi1@gmail.com \
FIREBASE_PROJECT_ID=your-project-id \
npm --prefix functions run bootstrap-admin
```

4. Confirm the script reports the expected user and project. It sets `role=superAdmin`; clients cannot set this role.
5. Sign the owner out of Firebase on every device, then sign in again so the ID token contains the new claim.
6. Open `/admin/login`, enter the verified email/password, and select **Sign in securely**.
7. Confirm the server redirects to `/admin`. If it says the server is not configured, recheck the Vercel server variables and redeploy. If it denies access, verify the email and bootstrap claim before retrying.

## Zimmedar access check

1. Open `/zimmedar/register` and create an Email/Password account, or use **Continue with Google**.
2. Verify the email address and submit the mosque request.
3. As Super Admin, independently contact the mosque committee, open **Zimmedar verification**, and approve the request.
4. The applicant signs out/in, opens `/zimmedar/login`, and selects the dashboard. The server checks the verified Auth user, `zimmedar` claim, assigned mosque and active private user record before rendering protected content.

## Advertising activation

1. Obtain real AdSense approval and ad unit IDs.
2. Configure consent and test devices.
3. Set `NEXT_PUBLIC_ADSENSE_CLIENT_ID`, `NEXT_PUBLIC_ADS_ENABLED=true`, `ADSENSE_PUBLISHER_ID` and remote ad settings.
4. Keep `NEXT_PUBLIC_ADS_REQUIRE_CONSENT=true` where consent is required.
5. Verify ads never cover prayer times, countdowns, announcements or private portals.

## Rollback

- Vercel: promote the previous successful deployment.
- Functions: redeploy the previous Git revision.
- Firestore rules/indexes: redeploy the previous reviewed configuration.
- Remote ads: disable the web switch immediately in Super Admin.
