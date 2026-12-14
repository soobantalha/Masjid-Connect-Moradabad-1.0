# Firebase email quota fix

## What was wrong

The Super Admin flow used Firebase **email-link sign-in** as its email factor. On the Firebase **Spark (free) plan**, this operation is limited to **5 email-link sign-in emails per project per day**. The Blaze plan limit is 25,000 per day.

Official reference: https://firebase.google.com/docs/auth/limits#email_sending_limits

The login page previously created/sent another email after password retries and did not retain its pending challenge across reloads. Repeated testing could therefore exhaust the small Spark allowance.

## Code correction in this package

- A pending challenge is now saved in the browser and sent back to the server.
- Password retries and page reloads reuse the same pending challenge instead of sending another email automatically.
- If that challenge was already verified, the login returns to password confirmation without another email.
- The Resend button is disabled after an `auth/quota-exceeded` response.
- The UI now states the exact Spark email-link limit and does not claim that retrying will fix it.
- With email verification enabled, the server still requires password sign-in, fresh single-use mailbox-link proof, matching account/email/device, and a second server-side password verification.
- The final policy is first-login/new-device verification: a browser is trusted after its first mailbox + password verification, so subsequent password sign-ins do not send another email. Set the server-only `ADMIN_EMAIL_VERIFICATION_REQUIRED` to `false` only for emergency password-only access.

## What cannot be reset by website code

A deployed website cannot increase or reset a Firebase project quota. Once the daily email-link sending allowance is exhausted:

1. Use a link that was already delivered while it remains valid and its 30-minute server challenge is active; or
2. Wait for the daily quota reset; or
3. In Firebase Console, open the correct project, go to **Usage and billing**, and upgrade to **Blaze** with a billing account, then redeploy only if project settings changed.

Do not repeatedly press Resend while the quota error is shown. This fix stops further waste but does not restore emails already counted against today's quota.

## Current sign-in mode

The default is first-login/new-device email verification. A trusted browser uses email and password only for later sessions. For emergency access, set `ADMIN_EMAIL_VERIFICATION_REQUIRED=false` on the server and redeploy.

## Verification after deployment in email-enabled mode

1. Sign in on the same browser used to request the link.
2. Confirm that the first password submission sends one link.
3. Refresh/retry with the password and confirm that the same pending challenge is used and no additional email is sent.
4. Open the delivered email link once.
5. Complete the requested password confirmation once and verify `/admin` opens.
6. Confirm that a consumed/expired challenge cannot be reused.
