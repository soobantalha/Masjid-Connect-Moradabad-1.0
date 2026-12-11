import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { sessionRequestSchema } from "@/lib/schemas";
import { syncZimmedarAccountDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function accountRecord(data: FirebaseFirestore.DocumentData | undefined) {
  if (!data) return null;
  return {
    status: typeof data.status === "string" ? data.status : undefined,
    displayName: typeof data.displayName === "string" ? data.displayName : undefined,
    mosqueId: typeof data.mosqueId === "string" ? data.mosqueId : undefined,
    reviewNote: typeof data.reviewNote === "string" ? data.reviewNote : undefined,
    rejectionReason: typeof data.rejectionReason === "string" ? data.rejectionReason : undefined,
    email: typeof data.email === "string" ? data.email : undefined,
    role: typeof data.role === "string" ? data.role : undefined,
  };
}

/**
 * Returns the signed-in applicant's private account/request state through the
 * Admin SDK. This keeps pre-approval communication available even if the
 * browser's Firestore rules have not been deployed yet.
 */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse({ error: "Server-side account verification is not configured." }, { status: 503 });
  }
  const body = await readJsonBody(request, sessionRequestSchema);
  if (!body.success) return body.response;

  try {
    const decoded = await auth.verifyIdToken(body.data.idToken, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled) {
      return jsonResponse({ error: "This account is disabled." }, { status: 403 });
    }

    const profileRef = db.collection("users").doc(user.uid);
    const requestRef = db.collection("zimmedar_requests").doc(user.uid);
    const [initialProfile, requestSnap] = await Promise.all([profileRef.get(), requestRef.get()]);
    let profile = initialProfile;
    const requestData = requestSnap.data();
    if (requestData?.ownerUid && requestData.ownerUid !== user.uid) {
      return jsonResponse({ error: "This verification request belongs to a different account." }, { status: 403 });
    }

    if (requestSnap.exists && !profile.exists) {
      const data = requestData!;
      const approved = data.status === "approved" && typeof data.mosqueId === "string";
      await profileRef.set({
        displayName: typeof data.fullName === "string" ? data.fullName : user.displayName ?? "Mosque Manager applicant",
        email: user.email ?? (typeof data.email === "string" ? data.email : null),
        emailVerified: user.emailVerified,
        authProvider: data.authProvider === "google.com" ? "google.com" : "password",
        mobilePrivate: typeof data.mobilePrivate === "string" ? data.mobilePrivate : "",
        role: "zimmedar",
        status: approved ? "active" : "pending",
        ...(approved ? { mosqueId: data.mosqueId } : {}),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      // This recovery path can create a missing manager profile. Mirror it
      // immediately instead of waiting for a manual reconciliation.
      await syncZimmedarAccountDirect(user.uid);
      profile = await profileRef.get();
    }

    return jsonResponse({
      profile: accountRecord(profile.data()),
      request: accountRecord(requestData),
      emailVerified: user.emailVerified,
    });
  } catch {
    return jsonResponse({ error: "Your account status could not be verified." }, { status: 401 });
  }
}
