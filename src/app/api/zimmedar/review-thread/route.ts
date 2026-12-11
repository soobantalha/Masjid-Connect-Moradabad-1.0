import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { reviewThreadRequestSchema } from "@/lib/schemas";
import { syncZimmedarRequestDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class ThreadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function serializeMessage(doc: FirebaseFirestore.QueryDocumentSnapshot) {
  const data = doc.data();
  return {
    id: doc.id,
    body: typeof data.body === "string" ? data.body : "",
    senderRole: data.senderRole === "superAdmin" ? "superAdmin" : "zimmedar",
    createdAt: typeof data.createdAt?.toDate === "function" ? data.createdAt.toDate().toISOString() : null,
  };
}

async function requireApplicant(idToken: string) {
  const auth = getFirebaseAdminAuth();
  if (!auth) throw new ThreadError("Server-side authentication is not configured.", 503);
  try {
    const decoded = await auth.verifyIdToken(idToken, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified) throw new ThreadError("A verified account is required.", 403);
    return user;
  } catch (error) {
    if (error instanceof ThreadError) throw error;
    throw new ThreadError("Your sign-in session could not be verified.", 401);
  }
}

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const db = getFirebaseAdminDb();
  if (!db) return jsonResponse({ error: "Server-side Firestore is not configured." }, { status: 503 });
  const body = await readJsonBody(request, reviewThreadRequestSchema);
  if (!body.success) return body.response;

  try {
    const user = await requireApplicant(body.data.idToken);
    const requestRef = db.collection("zimmedar_requests").doc(user.uid);
    const requestSnap = await requestRef.get();
    if (!requestSnap.exists) throw new ThreadError("No Mosque Manager verification request was found for this account.", 404);
    const requestData = requestSnap.data()!;
    if (requestData.ownerUid && requestData.ownerUid !== user.uid) {
      throw new ThreadError("This verification request belongs to a different account.", 403);
    }

    // A pre-approval profile is required for account status and communication.
    // Registration creates it atomically; this repairs legacy requests that
    // were written before the profile became part of registration.
    const profileRef = db.collection("users").doc(user.uid);
    const profileSnap = await profileRef.get();
    if (!profileSnap.exists) {
      const approved = requestData.status === "approved" && typeof requestData.mosqueId === "string";
      await profileRef.set({
        displayName: typeof requestData.fullName === "string" ? requestData.fullName : "Mosque Manager applicant",
        email: user.email ?? (typeof requestData.email === "string" ? requestData.email : null),
        emailVerified: true,
        authProvider: requestData.authProvider === "google.com" ? "google.com" : "password",
        mobilePrivate: typeof requestData.mobilePrivate === "string" ? requestData.mobilePrivate : "",
        role: "zimmedar",
        status: approved ? "active" : "pending",
        ...(approved ? { mosqueId: requestData.mosqueId } : {}),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }

    if (body.data.action === "get") {
      const messages = await requestRef.collection("messages").orderBy("createdAt", "asc").limit(100).get();
      return jsonResponse({
        status: typeof requestData.status === "string" ? requestData.status : "pending",
        reviewNote: typeof requestData.reviewNote === "string" ? requestData.reviewNote : "",
        messages: messages.docs.map(serializeMessage),
      });
    }

    if (requestData.status !== "pending" && requestData.status !== "evidence-requested") {
      throw new ThreadError("Replies are only available while the request is awaiting review.", 409);
    }
    if (profileSnap.exists && profileSnap.data()?.status === "active") {
      throw new ThreadError("This request has already been approved.", 409);
    }

    const message = body.data.message;
    const batch = db.batch();
    batch.set(requestRef.collection("messages").doc(), {
      body: message,
      senderRole: "zimmedar",
      senderUid: user.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    batch.set(requestRef, {
      status: "pending",
      lastMessage: message,
      lastMessageAt: FieldValue.serverTimestamp(),
      lastMessageBy: "zimmedar",
      applicantRespondedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.set(profileRef, {
      reviewStatus: "pending",
      lastApplicantReplyAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await batch.commit();
    const sheetsSynced = await syncZimmedarRequestDirect(user.uid);
    return jsonResponse({ success: true, status: "pending", sheetsSynced });
  } catch (error) {
    if (error instanceof ThreadError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Mosque Manager review thread failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "The review conversation could not be loaded." }, { status: 500 });
  }
}
