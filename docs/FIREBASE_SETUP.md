# Firebase Setup

## 1. Create two projects

Create separate development and production Firebase projects. Enable:

- Authentication: **Email/Password** and **Google**. Disable Phone if you want to remove the legacy provider completely.
- Cloud Firestore in a suitable Indian/asia region.
- Cloud Functions with Node.js 20 **only if the owner chooses a plan that permits Functions deployment**. Firebase currently requires Blaze to deploy Cloud Functions; Spark does not support Functions deployment.
- Cloud Messaging for web push.
- App Check for production web (recommended before public launch).

Register a **Web App**. This is a web-only project; no Android app or mobile configuration is required.

## 2. Web environment

Populate `.env.local` from `.env.example`:

```dotenv
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_VAPID_KEY=...
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
NEXT_PUBLIC_SITE_URL=https://your-domain.example

# Server-only. Never prefix with NEXT_PUBLIC_.
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}
```

`FIREBASE_SERVICE_ACCOUNT_JSON` is used by the Next.js server route/layout to verify Super Admin ID tokens and session cookies. On Vercel, paste the complete single-line service-account JSON into this server-only variable. Alternatively use `GOOGLE_SERVICE_ACCOUNT_JSON`, which the server also accepts. Do not expose it to browser code or commit it.

Add every deployment/preview domain to Firebase Authentication → Settings → Authorised domains. Google popup sign-in and email action links will not work from an unauthorised host.

## 3. Deploy rules and backend

```bash
firebase login
firebase use your-project-id
firebase deploy --only firestore:rules,firestore:indexes
cd functions && npm ci && npm run build
cd ..
firebase deploy --only functions
```

Functions target `asia-south1`. The Firestore query indexes in `firestore.indexes.json` are required for directory, event, logs and annual verification queries.

**Spark constraint:** Authentication and Firestore can run on Spark, but Cloud Functions cannot be newly deployed on Spark. Do not enable billing under the project's no-paid-billing constraint. Use the Emulator Suite for Functions tests. Live approval/status callables, privileged Zimmedar writes, scheduled jobs and callable Sheets sync remain unavailable until they are migrated to a Spark-compatible server backend or the owner explicitly approves a Functions-capable plan.

## 4. Bootstrap the owner Super Admin

1. Create and email-verify an Email/Password user in Firebase Authentication.
2. Use a securely stored service account locally.
3. Run:

```bash
cd functions
GOOGLE_APPLICATION_CREDENTIALS=/secure/service-account.json \
SUPER_ADMIN_EMAIL=owner@example.com \
FIREBASE_PROJECT_ID=your-project-id \
npm run bootstrap-admin
```

4. Sign out/in to refresh custom claims. The account must have `role=superAdmin` and a verified email. Never expose a public bootstrap endpoint or allow a client to write this role.

## 5. Admin session verification

The Next.js server verifies the ID token with Firebase Admin SDK, checks the current Auth user, verified email and role claim, and issues an HttpOnly session cookie. The `/admin` server page checks the current `superAdmin` claim and disabled status on every request. The `/zimmedar/dashboard` server layout additionally requires an active private user record, verified email and matching mosque claim. Firestore rules and callable functions independently enforce the same boundaries. A forged client-side role field cannot grant access.

## 6. FCM web push

Generate a Web Push certificate/VAPID key in Project Settings → Cloud Messaging and set `NEXT_PUBLIC_FIREBASE_VAPID_KEY`. The dynamic `/firebase-messaging-sw.js` route uses only public Firebase config. Users must grant notification permission; browser/OS support varies.

## 7. Server secrets

Set Functions secrets/environment values for Sheets and workbook sharing:

```bash
firebase functions:secrets:set GOOGLE_SERVICE_ACCOUNT_JSON
firebase functions:secrets:set SUPER_ADMIN_BOOTSTRAP_EMAILS
```

`GOOGLE_SERVICE_ACCOUNT_JSON` must contain the complete JSON document, not a path. Alternatively use the Functions runtime service account with Application Default Credentials and grant only the required Sheets/Drive permissions. Restrict secret access and rotate credentials regularly. These Functions secrets are separate from the Next.js `FIREBASE_SERVICE_ACCOUNT_JSON` used for admin sessions.

## 8. Validation

- Register a Zimmedar with email/password, verify the email, and submit a request.
- Register another test applicant through Google Sign-In.
- Confirm each request appears only in Super Admin and shows the correct provider/email status.
- Approve one request and verify the user receives `role=zimmedar` and the assigned `mosqueId` after token refresh.
- Confirm pending, suspended and revoked users cannot open protected dashboard data.
- Confirm a user cannot write another mosque through Firestore or a callable.
- Publish timings and check `prayer_update_logs`, `audit_logs`, public schedule and FCM log.
- Test password reset for Zimmedar and Super Admin.
- Test `/admin` with no session, a forged cookie, a non-admin account and a valid Super Admin session.

No deployment or authentication success should be claimed until these checks pass in the target project.
