# Security Architecture

## Trust boundaries

- Browsers are untrusted web clients.
- Firebase Authentication provides email/Google identity, not mosque authority. SMS OTP is not used.
- Firestore Security Rules enforce direct reads/writes.
- Cloud Functions validate every privileged mutation and admin custom claim.
- Google service-account credentials exist only in server environments.

## Roles

| Role | Access |
|---|---|
| Visitor | Public active/verified mosque data; local preferences; no account required |
| Applicant | Own pending request and login history only |
| Zimmedar | Assigned mosque only; active account checked again in Cloud Functions |
| Super Admin | Verified email + server-issued `superAdmin` claim; full private operations |

Custom claims are issued only by Admin SDK scripts/functions. Suspending, revoking and annual re-verification clear claims and revoke refresh tokens. `requireActiveZimmedarAccount` also checks the private user record so stale claims cannot continue publishing.

The Next.js `/admin` and `/zimmedar/dashboard` server layouts accept only HttpOnly session cookies created after Firebase Admin verifies an ID token. The session routes check the current Auth user, verified email, role claims and active database record; the server layouts re-check the session, current role, disabled status and mosque assignment on every request. There is no public admin-registration or client role-assignment endpoint. Pending, rejected, suspended, revoked, unverified and cross-mosque accounts cannot establish a Zimmedar session.

## Data protection

- Private Zimmedar phone numbers live in `users` and `zimmedar_requests`, never public mosque documents.
- Rules allow registration create only when the document ID/UID match, the signed-in email is verified and the request email matches the Firebase Auth token. Mobile numbers are private contact fields, not authentication factors.
- Direct client writes to mosques, schedules, events, announcements, settings and audit logs are denied.
- `visitor_tokens` are server-only and keyed by a SHA-256 token hash.
- Analytics use daily aggregates; no public visitor profile or precise-location history is stored.
- Service-account JSON, `.env.local`, debug logs and local Firebase configuration are Git-ignored.

## Audit and recovery

Schedule changes, verification decisions, settings changes, notifications and Sheets runs write actor/action/target/old/new/timestamp records. Account recovery, mobile-number changes and responsibility transfer require Super Admin review. Annual verification is scheduled weekly.

## Deployment hardening checklist

- Enforce App Check on callable functions and Firestore after development testing.
- Add rate limits/WAF at the hosting edge for public callables and authentication endpoints.
- Require MFA for the owner Google/Firebase account and production hosting.
- Restrict authorised Auth domains and OAuth redirect URIs.
- Configure Firebase budget alerts and Functions max instances.
- Export Firestore backups and test restoration.
- Review IAM: remove broad Editor/Owner roles from service accounts.
- Rotate VAPID, service-account and deployment credentials if exposed.
- Validate security rules with the Emulator Suite before every release.
- Keep dependencies patched and review GitHub Actions permissions.

## Known external requirements

The rules and functions in this repository have not been deployed or penetration-tested against a live Firebase project. Live email/Google provider behaviour, App Check, domain restrictions, IAM, backup policy and incident response require owner configuration and independent security review before launch.
