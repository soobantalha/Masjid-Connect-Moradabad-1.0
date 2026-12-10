# Admin team and delegated access

The owner Super Admin can invite trusted people from **Super Admin → Team & access**. Delegated members do not receive the `superAdmin` custom claim and cannot manage other team members.

## Invite a team member

1. Add their full name and verified email.
2. Choose a role:
   - **Mosque Verifier:** review applications, request evidence and view reports.
   - **Content Editor:** manage mosques, events, announcements and prayer schedules.
   - **Report Analyst:** read reports and analytics.
   - **Custom Access:** grant only selected permissions.
3. Share `https://masjidconnectmbd.vercel.app/admin/login` with the person.
4. They sign in using **Continue with Google** with that verified email, or an Email/Password Auth user that the owner created in Firebase Authentication.

The session route checks the active team record on every privileged API call. Suspended or removed members lose access, and suspension revokes refresh tokens. All invitations, permission changes, suspensions and removals are written to the private audit log.

## Permissions

- `verify_mosques` — approve/reject manager requests, request evidence and suspend manager access.
- `manage_mosques` — create and edit public mosque records.
- `manage_content` — publish events and announcements.
- `manage_prayers` — correct and restore prayer schedules.
- `manage_notifications` — send configured notifications.
- `view_reports` — read operational and visitor reports.
- `manage_sheets` — run Google Sheets synchronization.
- `manage_settings` — change global and advertising settings.

Team membership is stored privately in `admin_team_members`. Client writes are denied by Firestore rules; only the server-side Super Admin team API can modify it. The owner account remains the only `superAdmin` and is the only role that can grant access.

## Verification workflow

An applicant can identify themselves as Imam, Mutawalli, committee member or authorised representative. Imam and Mutawalli names are optional. The admin reviewer sees these details, contacts the mosque committee independently, and records evidence requests and the final decision. Email/Google verification never replaces manual approval.
