/**
 * One-time owner bootstrap. Run locally with Application Default Credentials:
 *   GOOGLE_APPLICATION_CREDENTIALS=/secure/path/service-account.json \
 *   SUPER_ADMIN_EMAIL=owner@example.com npm --prefix functions run bootstrap-admin
 *
 * Never expose this script or service-account credentials through the web app.
 */
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL;
  if (!email) throw new Error("Set SUPER_ADMIN_EMAIL to the verified Firebase Auth user that will own Super Admin access.");
  initializeApp({ credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT });
  const auth = getAuth();
  const user = await auth.getUserByEmail(email);
  if (!user.emailVerified) throw new Error("Verify this user's email in Firebase Authentication before granting Super Admin access.");
  await auth.setCustomUserClaims(user.uid, { ...user.customClaims, role: "superAdmin" });
  await getFirestore().collection("users").doc(user.uid).set({
    displayName: user.displayName ?? "Super Admin",
    email: user.email,
    role: "superAdmin",
    status: "active",
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  console.log(`Super Admin role granted to ${email} (${user.uid}). Sign out and back in to refresh the ID token.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
