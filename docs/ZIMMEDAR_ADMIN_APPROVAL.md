# Zimmedar Approval Without Cloud Functions

Core Zimmedar review and suspension now run through a verified Next.js server route:

`POST /api/admin/zimmedar-actions`

This removes the Blaze/Cloud Functions dependency for the critical approval path while keeping privileged writes server-side.

## Security checks

- Requires the HttpOnly Super Admin session cookie.
- Verifies the session cookie, Auth user, verified email and `superAdmin` custom claim.
- Rejects cross-origin mutations and invalid payloads.
- Requires the applicant request email to match the Firebase Auth account and be verified.
- Creates the mosque and active Zimmedar profile, then issues `{ role: "zimmedar", mosqueId }` claims.
- Writes verification history and an audit record.
- Suspension/revocation clears custom claims and revokes refresh tokens.
- Retrying an already-approved request is idempotent and does not create a second mosque.

## Apply

Copy the files in `masjid-connect-zimmedar-admin-fix.zip` over the project root, commit, push and redeploy Vercel. No new environment variable is required beyond the existing Admin service-account configuration.

## Firestore rules are still required

The browser must be able to read account/request status, and Firestore must allow the applicant's own pending records. The project rules already contain those checks, but they must be deployed to the live Firebase project. A `permission-denied` error during registration means this deployment step is still pending.

From the project root in PowerShell:

```powershell
npx firebase-tools login
npx firebase-tools deploy --project namaz-timing-mbd --only firestore:rules,firestore:indexes
```

Use the Google account that owns the Firebase project. This does not require Cloud Functions or Blaze billing. After deployment, refresh the site and submit again.

## Use

1. The applicant signs in with Google/email and submits `/zimmedar/register`.
2. Super Admin opens `/admin` → **Zimmedar verification**.
3. Review the request, independently confirm the mosque role, and select **Approve verified Zimmedar**.
4. The applicant signs out and back in, then opens the Zimmedar dashboard.

Other Cloud Functions features (notifications, Sheets automation, scheduled jobs and parts of prayer/event management) still require deployment. They are not implied to be live by this fix.
