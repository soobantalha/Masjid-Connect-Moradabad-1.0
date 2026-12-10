# Zimmedar Registration, Review and Prayer Publishing

The critical Zimmedar flow runs through verified Next.js route handlers instead of relying on undeployed Cloud Functions:

- `POST /api/zimmedar/registration` — creates the applicant request and pending private profile atomically.
- `POST /api/zimmedar/account` — returns the signed-in applicant's private account/request status.
- `POST /api/zimmedar/review-thread` — reads the applicant's own review conversation and sends replies.
- `POST /api/admin/zimmedar-actions` — Super Admin review, pre-approval notes, suspension and account status.
- `POST /api/zimmedar/prayer-times` — publishes the assigned mosque's daily Azaan/Jamaat schedule.

This removes the Blaze/Cloud Functions dependency for registration, review, communication and prayer-time updates while keeping privileged writes server-side.

## Security checks

- Admin mutations require the HttpOnly Super Admin session cookie and a current verified `superAdmin` claim.
- Zimmedar prayer updates require the HttpOnly Zimmedar session cookie, a verified email, an active private profile and matching `zimmedar`/`mosqueId` claims.
- Pre-approval registration/account/thread routes verify the applicant's Firebase ID token and email. They only use the authenticated UID's request/profile.
- The server ignores any client-supplied mosque ID for prayer updates. The schedule path is derived from the verified claim and matching active profile.
- Replies are allowed only for `pending` or `evidence-requested` requests; an applicant cannot reopen a final decision.
- Mutations reject cross-origin browser requests and invalid/oversized JSON payloads.
- Approval requires the request email to match the verified Firebase Auth account.
- Approval creates the mosque and active Zimmedar profile, then issues `{ role: "zimmedar", mosqueId }` claims.
- Verification history and audit records are written for review decisions.
- Suspension/revocation clears custom claims and revokes refresh tokens.

## Pre-approval profile, notes and replies

Registration creates `users/{uid}` with `status: "pending"` and `zimmedar_requests/{uid}` in one server-side transaction. A request can therefore never be the only record left behind by a failed profile write.

The Super Admin review modal supports two actions before approval:

1. **Send message** stores a private note in the request's `messages` subcollection and mirrors the latest note to the request and private profile.
2. **Request evidence** changes the request to `evidence-requested`, saves the note and adds it to the same conversation.

The applicant signs in at `/zimmedar/login`. The account route reads the private request/profile through the Admin SDK, and the review-thread route returns only that applicant's messages. The applicant can reply while the request is `pending` or `evidence-requested`; a reply returns an evidence-requested application to the Super Admin's `pending` queue without granting any access. Manual approval remains mandatory.

## Prayer-time CORS repair

The browser previously called:

`https://asia-south1-namaz-timing-mbd.cloudfunctions.net/updatePrayerTimes`

That callable is not deployed in the current project (the endpoint returns 404), so its preflight has no usable CORS response and the browser reports `net::ERR_FAILED`.

The Zimmedar dashboard now posts to the same-origin `POST /api/zimmedar/prayer-times` route. The route:

1. verifies the Zimmedar HttpOnly session and current Auth user;
2. checks verified email, role claim and the active private profile's matching mosque;
3. validates all six prayer entries;
4. writes the assigned mosque's schedule, update log, audit record and sync queue entry in one transaction.

No browser call to the Cloud Function is needed for this path. Other Cloud Functions features (notifications, Sheets automation, scheduled jobs and parts of event management) still require deployment and are not implied to be live.

## Apply

Copy the changed files from `masjid-connect-zimmedar-fix.zip` over the project root, preserving their paths. Commit, push and **redeploy Vercel**. No new environment variables are required beyond the existing public Firebase values and server-only Admin service-account configuration.

Deploy Firestore rules/indexes as well. Server routes bypass rules through the Admin SDK, but browser dashboard reads still depend on correctly deployed rules:

```powershell
npx firebase-tools login
npx firebase-tools deploy --project namaz-timing-mbd --only firestore:rules,firestore:indexes
```

## Use

1. The applicant signs in with Google/email and submits `/zimmedar/register`.
2. The pending private profile and request are created together.
3. Super Admin opens `/admin` → **Zimmedar verification**.
4. Send a pre-approval message or **Request evidence** with a note.
5. The applicant signs in at `/zimmedar/login`, reads the note and replies.
6. Super Admin reviews the reply, independently confirms the mosque role and selects **Approve verified Zimmedar**.
7. The applicant signs out and back in, then opens the Zimmedar dashboard.
8. Publish prayer times from **Prayer timings**; the update uses the same-origin server route.

## Live verification still required

Source tests and a production build verify the implementation, not the live Firebase/Vercel deployment. At the latest check, the deployed Vercel site still returned 404 for `/api/zimmedar/registration`, `/api/zimmedar/account`, `/api/zimmedar/review-thread` and `/api/zimmedar/prayer-times`, so the new code was not live yet. Redeploy before running the live checklist.
