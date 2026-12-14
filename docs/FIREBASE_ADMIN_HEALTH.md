# Firebase health, storage and new-device verification

## What the owner can now see in Admin

Open **Admin → Firebase & storage** (Super Admin only) to view:

- Browser Firebase configuration and a live public Firestore query check.
- Firebase Admin credential source and project ID (never the secret key).
- Firestore server connectivity, read latency and document counts for known collections.
- Storage bucket connection, scanned bytes, file count, prefix breakdown, largest files and temporary cleanup candidates.
- Trusted Super Admin devices, with a revoke action.
- A **Refresh public data** action that clears the app cache and re-reads Firestore.

Firestore's billed database storage size is not exposed by the client API and is shown in Firebase/Google Cloud Console. The dashboard deliberately reports document counts rather than inventing a byte estimate.

## Fixing a disconnected Firebase project

The server now supports these credential forms:

1. `FIREBASE_SERVICE_ACCOUNT_JSON` (full service-account JSON), or
2. `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64`, or
3. `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`, or
4. `GOOGLE_APPLICATION_CREDENTIALS` / Google Application Default Credentials.

`FIREBASE_PROJECT_ID` may be omitted when the JSON contains `project_id`. When both are supplied, `FIREBASE_PROJECT_ID` is the target project and normally matches the credential's `project_id`. A cross-project service account is supported only if it has IAM access to that target project. The health page separately flags a mismatch between the public web project and the Admin target project.

Also configure the four public web values:

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

For Storage, set `FIREBASE_STORAGE_BUCKET` (or `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`) to the exact bucket name. If omitted, the server tries `<project>.firebasestorage.app` and `<project>.appspot.com`.

After changing Vercel environment values, redeploy. Then open the Firebase health page and press **Refresh public data** to remove stale cached pages.

## New-device email verification

`ADMIN_EMAIL_VERIFICATION_REQUIRED` defaults to enabled unless explicitly set to `false`.

- A new browser has no trusted-device record, so password sign-in requests a secure email-link proof.
- After mailbox verification and password confirmation, the original browser is trusted in `admin_trusted_devices`.
- Later sessions on that browser use password authentication without another email.
- Clearing browser storage creates a new device ID and requires verification again.
- Revoking a device in the admin panel forces email verification on its next login.

For emergency access only, set `ADMIN_EMAIL_VERIFICATION_REQUIRED=false` on the server and redeploy.

## Storage cleanup safety

The page never auto-deletes data. It lists large objects and temporary-prefix objects older than 30 days. A deletion:

- requires Super Admin access,
- requires the exact object path as confirmation,
- deletes one object only,
- records an `audit_logs` entry when Firestore is available.

The scan is capped at 1,000 objects to protect quota and response time. If truncated, the UI says so. Use Google Cloud Storage for a complete bucket-wide inventory.
