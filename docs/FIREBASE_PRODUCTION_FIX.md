# Firebase Production Fix — Apply and Configure

## What changed

- Demo mode and all sample mosque/admin/Zimmedar records have been removed.
- Firebase is now mandatory for public records and authentication.
- Missing Firebase configuration is shown clearly instead of falling back to sample data.
- Super Admin bootstrap defaults to `soobantalhashamsi1@gmail.com`.
- Admin and Zimmedar routes still require verified server-side sessions.
- Public Firestore reads, authentication, Admin SDK parsing and environment validation were checked.

## Apply the corrected folder

Copy the **contents** of `masjid-connect-corrected` into the existing project root, replacing files with the same paths. Do not copy `node_modules`, `.next`, `.git` or any service-account JSON. If the old `src/app/admin/demo-data.ts` remains after replacement, delete it; it is no longer used.

Then run:

```bash
npm ci
npm test
npx tsc --noEmit
npm --prefix functions run build
rm -rf .next
npm run build
```

On Windows PowerShell, use `Remove-Item -Recurse -Force .next` instead of `rm -rf .next`.

## Required environment

Create `.env.local` for local development. In Vercel, add the same values under Project Settings → Environment Variables and redeploy.

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
NEXT_PUBLIC_SITE_URL=https://your-production-domain
FIREBASE_PROJECT_ID=
FIREBASE_SERVICE_ACCOUNT_JSON=
SUPER_ADMIN_EMAIL=soobantalhashamsi1@gmail.com
```

`FIREBASE_SERVICE_ACCOUNT_JSON` is the complete single-line service-account JSON and must remain server-only. Never rename it with a `NEXT_PUBLIC_` prefix.

## Firebase Console checklist

1. Authentication → Sign-in method: enable Email/Password and Google.
2. Authentication → Settings → Authorized domains: add the Vercel/custom domain.
3. Create Cloud Firestore and deploy `firestore.rules` and `firestore.indexes.json`.
4. Create and email-verify `soobantalhashamsi1@gmail.com` in Firebase Authentication.
5. Run the owner bootstrap locally with the service-account credential:

```bash
GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/service-account.json \
FIREBASE_PROJECT_ID=your-project-id \
SUPER_ADMIN_EMAIL=soobantalhashamsi1@gmail.com \
npm --prefix functions run bootstrap-admin
```

6. Sign out/in to refresh the custom claim, then open `/admin/login`.

There is no demo login or sample-data fallback. Public mosque records appear only after approved records exist in Firestore.
