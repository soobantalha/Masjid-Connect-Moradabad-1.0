# Super Admin security

The Super Admin workspace uses two independent factors for every session:

1. Firebase email/password authentication.
2. A fresh Firebase email-link sign-in opened from the administrator mailbox.

A previously verified Firebase account is not enough for factor 2. The server accepts only an ID token whose `firebase.sign_in_provider` is `emailLink`, then binds a short-lived, single-use challenge to the verified account and email. The password is verified again on the server before an HttpOnly admin cookie is issued. A challenge expires after 30 minutes and cannot be replayed.

## Required Firebase setup

1. In **Firebase Console → Authentication → Sign-in method**, enable **Email/Password** and enable **Email link (passwordless sign-in)** for the same provider.
2. In **Authentication → Settings → Authorized domains**, include the production website domain and the Vercel preview domain used for testing.
3. Create the owner Email/Password user and verify its email. Run the existing admin bootstrap so the account has the `superAdmin` custom claim.
4. Keep `NEXT_PUBLIC_FIREBASE_*` values configured on the website. No email-provider API key is required because Firebase sends the email-link message.
5. Sign in at `/admin/login`, open the fresh email link, then enter the password again. The email link may be opened on another device; the original sign-in tab can also continue after the mailbox step.

Do not disable the email-link provider after setup. If sign-in reports `auth/operation-not-allowed`, enable it in Firebase and retry. Do not replace this with a client-only “email verified” boolean or a reusable device flag.
