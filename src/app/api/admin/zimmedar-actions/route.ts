import { randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
} from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { zimmedarAdminActionSchema } from "@/lib/schemas";
import { AccessError, requireAdminAccess } from "@/lib/privileged-auth";
import { canAdmin } from "@/lib/admin-permissions";
import { syncMosqueDirect, syncZimmedarAccountDirect, syncZimmedarRequestDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class ActionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function serializeMessage(doc: FirebaseFirestore.QueryDocumentSnapshot) {
  const data = doc.data();
  return {
    id: doc.id,
    body: typeof data.body === "string" ? data.body : "",
    senderRole: data.senderRole === "zimmedar" ? "zimmedar" : "superAdmin",
    senderName: typeof data.senderName === "string" ? data.senderName : null,
    senderEmail: typeof data.senderEmail === "string" ? data.senderEmail : null,
    createdAt: typeof data.createdAt?.toDate === "function" ? data.createdAt.toDate().toISOString() : null,
  };
}

function actorAuditFields(actor: { uid: string; email?: string; displayName?: string; role?: string }) {
  return {
    actorId: actor.uid,
    actorEmail: actor.email ?? null,
    actorName: actor.displayName ?? null,
    actorRole: actor.role ?? null,
  };
}

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin admin actions are not allowed." }, { status: 403 });
  }

  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse({ error: "Server-side administrator verification is not configured." }, { status: 503 });
  }

  let actor;
  try {
    actor = await requireAdminAccess();
  } catch (error) {
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Verified administrator access is required." },
      { status: error instanceof AccessError ? error.status : 403 },
    );
  }

  const body = await readJsonBody(request, zimmedarAdminActionSchema);
  if (!body.success) return body.response;
  const mayView = canAdmin(actor.permissions, "verify_mosques", actor.isSuperAdmin)
    || canAdmin(actor.permissions, "view_reports", actor.isSuperAdmin);
  const mayVerify = canAdmin(actor.permissions, "verify_mosques", actor.isSuperAdmin);
  if (body.data.action === "getThread" ? !mayView : !mayVerify) {
    return jsonResponse({ error: "Your admin role does not include mosque verification access." }, { status: 403 });
  }

  try {
    if (body.data.action === "setStatus") {
      const { uid, status } = body.data;
      const userRef = db.collection("users").doc(uid);
      const snap = await userRef.get();
      if (!snap.exists) throw new ActionError("Mosque Manager user not found.", 404);
      const data = snap.data()!;
      await userRef.set({ status, updatedAt: FieldValue.serverTimestamp(), statusChangedBy: actor.uid }, { merge: true });
      if (status === "active") {
        if (typeof data.mosqueId !== "string") throw new ActionError("This account has no assigned mosque.", 409);
        await auth.setCustomUserClaims(uid, { role: "zimmedar", mosqueId: data.mosqueId });
      } else {
        await auth.setCustomUserClaims(uid, {});
        await auth.revokeRefreshTokens(uid);
      }
      await db.collection("audit_logs").add({
        ...actorAuditFields(actor),
        action: `zimmedar.${status}`,
        targetType: "user",
        targetId: uid,
        oldValues: { status: data.status ?? null },
        newValues: { status },
        createdAt: FieldValue.serverTimestamp(),
      });
      const sheetsSynced = await syncZimmedarAccountDirect(uid);
      return jsonResponse({ success: true, status, sheetsSynced });
    }

    if (body.data.action === "getThread") {
      const { requestId } = body.data;
      const requestRef = db.collection("zimmedar_requests").doc(requestId);
      const snap = await requestRef.get();
      if (!snap.exists) throw new ActionError("Mosque Manager request not found.", 404);
      const data = snap.data()!;
      const messages = await requestRef.collection("messages").orderBy("createdAt", "asc").limit(100).get();
      return jsonResponse({
        request: {
          status: typeof data.status === "string" ? data.status : "pending",
          reviewNote: typeof data.reviewNote === "string" ? data.reviewNote : "",
        },
        messages: messages.docs.map(serializeMessage),
      });
    }

    if (body.data.action === "message") {
      const { requestId, message } = body.data;
      const requestRef = db.collection("zimmedar_requests").doc(requestId);
      const snap = await requestRef.get();
      if (!snap.exists) throw new ActionError("Mosque Manager request not found.", 404);
      const data = snap.data()!;
      const status = typeof data.status === "string" ? data.status : "pending";
      if (status !== "pending" && status !== "evidence-requested") {
        throw new ActionError("Pre-approval notes can only be sent while a request is awaiting review.", 409);
      }
      const ownerUid = typeof data.ownerUid === "string" ? data.ownerUid : requestId;
      if (ownerUid !== requestId) {
        throw new ActionError("The request owner does not match its account ID.", 409);
      }
      const profileRef = db.collection("users").doc(ownerUid);
      const profileSnap = await profileRef.get();
      const batch = db.batch();
      batch.set(requestRef.collection("messages").doc(), {
        body: message,
        senderRole: "superAdmin",
        senderUid: actor.uid,
        senderName: actor.displayName,
        senderEmail: actor.email,
        createdAt: FieldValue.serverTimestamp(),
      });
      batch.set(requestRef, {
        status,
        reviewNote: message,
        lastMessage: message,
        lastMessageAt: FieldValue.serverTimestamp(),
        lastMessageBy: "superAdmin",
        lastMessageByName: actor.displayName,
        lastMessageByEmail: actor.email,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      // Mirror the latest note onto the private pre-approval profile so the
      // applicant's account/status view has it even before opening the thread.
      batch.set(profileRef, {
        ...(profileSnap.exists ? {} : {
          displayName: typeof data.fullName === "string" ? data.fullName : "Mosque Manager applicant",
          email: typeof data.email === "string" ? data.email : null,
          emailVerified: data.emailVerified === true,
          authProvider: data.authProvider === "google.com" ? "google.com" : "password",
          mobilePrivate: typeof data.mobilePrivate === "string" ? data.mobilePrivate : "",
          role: "zimmedar",
          status: "pending",
          createdAt: FieldValue.serverTimestamp(),
        }),
        reviewNote: message,
        reviewStatus: status,
        lastReviewMessage: message,
        lastReviewMessageAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await batch.commit();
      const [requestSaved, accountSaved] = await Promise.all([
        syncZimmedarRequestDirect(requestId),
        syncZimmedarAccountDirect(ownerUid),
      ]);
      return jsonResponse({ success: true, sheetsSynced: requestSaved && accountSaved });
    }

    const { requestId, decision, reason } = body.data;
    const requestRef = db.collection("zimmedar_requests").doc(requestId);
    if (decision === "evidence-requested" && !reason.trim()) {
      throw new ActionError("Write what evidence is required before requesting it.", 400);
    }

    if (decision === "approved") {
      const initial = await requestRef.get();
      if (!initial.exists) throw new ActionError("Mosque Manager request not found.", 404);
      const initialData = initial.data()!;
      if (typeof initialData.ownerUid !== "string" || typeof initialData.email !== "string") {
        throw new ActionError("The applicant account details are incomplete.", 409);
      }
      if (initialData.ownerUid !== requestId) {
        throw new ActionError("The request owner does not match its account ID.", 409);
      }
      const authUser = await auth.getUser(initialData.ownerUid);
      if (!authUser.emailVerified) throw new ActionError("The applicant email is not verified.", 409);
      if (authUser.email?.toLowerCase() !== initialData.email.toLowerCase()) {
        throw new ActionError("The request email no longer matches the Firebase Auth account.", 409);
      }

      // Retrying an already-approved request is safe and repairs a missing
      // custom claim without creating a second mosque.
      if (initialData.status === "approved") {
        if (typeof initialData.mosqueId !== "string") throw new ActionError("The approved mosque is missing.", 409);
        await auth.setCustomUserClaims(initialData.ownerUid, { role: "zimmedar", mosqueId: initialData.mosqueId });
        await Promise.all([
          syncZimmedarRequestDirect(requestId),
          syncZimmedarAccountDirect(initialData.ownerUid),
        ]);
        return jsonResponse({ success: true, status: decision, mosqueId: initialData.mosqueId });
      }
    }

    const mosqueId = decision === "approved" ? `mcm-mbd-${randomBytes(5).toString("hex")}` : null;
    let ownerUid = "";

    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(requestRef);
      if (!snap.exists) throw new ActionError("Mosque Manager request not found.", 404);
      const data = snap.data()!;
      if (data.status !== "pending" && data.status !== "evidence-requested") {
        throw new ActionError("This request has already reached a final decision.", 409);
      }
      if (decision === "approved" && data.emailVerified !== true) {
        throw new ActionError("The applicant email must be verified before approval.", 409);
      }
      ownerUid = typeof data.ownerUid === "string" ? data.ownerUid : "";
      if (!ownerUid) throw new ActionError("The applicant account is missing.", 409);
      if (ownerUid !== requestId) {
        throw new ActionError("The request owner does not match its account ID.", 409);
      }

      const messageBody = reason || (decision === "approved" ? "Your request has been approved." : decision === "rejected" ? "Your request has been rejected." : "Additional evidence is required.");

      if (decision === "approved" && mosqueId) {
        transaction.set(db.collection("mosques").doc(mosqueId), {
          id: mosqueId,
          name: data.mosqueName,
          address: data.mosqueAddress,
          locality: data.locality ?? "",
          city: data.city ?? "Moradabad",
          state: data.state ?? "Uttar Pradesh",
          phone: data.mosqueOfficialPhone ?? null,
          publicContactName: data.publicContactName ?? null,
          publicContactPhone: data.publicContactPhone ?? null,
          googleMapsUrl: data.googleMapsUrl ?? null,
          latitude: typeof data.latitude === "number" ? data.latitude : null,
          longitude: typeof data.longitude === "number" ? data.longitude : null,
          imamName: data.imamName ?? null,
          mutawalliName: data.mutawalliName ?? null,
          maktabAvailable: data.maktabAvailable === true,
          maktabDetails: data.maktabDetails ?? null,
          janazahAvailable: data.janazahAvailable === true,
          charpaiAvailable: data.charpaiAvailable === true,
          charpaiCount: typeof data.charpaiCount === "number" ? data.charpaiCount : null,
          facilities: Array.isArray(data.facilities) ? data.facilities : [],
          verified: true,
          active: true,
          zimmedarId: ownerUid,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        transaction.set(db.collection("users").doc(ownerUid), {
          displayName: data.fullName,
          email: data.email ?? null,
          emailVerified: data.emailVerified === true,
          authProvider: data.authProvider ?? "password",
          mobilePrivate: data.mobilePrivate,
          role: "zimmedar",
          status: "active",
          mosqueId,
          approvedAt: FieldValue.serverTimestamp(),
          nextVerificationAt: Timestamp.fromDate(new Date(Date.now() + 365 * 86400000)),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }

      // Keep the private profile's review state in sync with the request.
      // The profile exists from registration; this also repairs older requests
      // whose pre-approval profile was not created by the former client flow.
      transaction.set(db.collection("users").doc(ownerUid), {
        reviewNote: reason,
        reviewStatus: decision,
        lastReviewMessage: messageBody,
        lastReviewMessageAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(requestRef, {
        status: decision,
        reviewedBy: actor.uid,
        reviewedByName: actor.displayName,
        reviewedByEmail: actor.email,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewNote: reason,
        mosqueId,
        lastMessage: messageBody,
        lastMessageAt: FieldValue.serverTimestamp(),
        lastMessageBy: "superAdmin",
      }, { merge: true });
      transaction.set(requestRef.collection("messages").doc(), {
        body: messageBody,
        senderRole: "superAdmin",
        senderUid: actor.uid,
        senderName: actor.displayName,
        senderEmail: actor.email,
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("verification_history").doc(), {
        requestId,
        decision,
        note: reason,
        actorId: actor.uid,
        actorName: actor.displayName,
        actorEmail: actor.email,
        actorRole: actor.role,
        ownerUid,
        mosqueId,
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("audit_logs").doc(), {
        ...actorAuditFields(actor),
        action: `zimmedar.${decision}`,
        targetType: "zimmedar_request",
        targetId: requestId,
        oldValues: { status: data.status },
        newValues: { status: decision, mosqueId },
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    if (decision === "approved" && mosqueId) {
      await auth.setCustomUserClaims(ownerUid, { role: "zimmedar", mosqueId });
      await syncMosqueDirect(mosqueId);
    }
    const [requestSaved, accountSaved] = await Promise.all([
      syncZimmedarRequestDirect(requestId),
      syncZimmedarAccountDirect(ownerUid),
    ]);

    return jsonResponse({ success: true, status: decision, mosqueId, sheetsSynced: requestSaved && accountSaved });
  } catch (error) {
    if (error instanceof ActionError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Mosque Manager admin action failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "The Mosque Manager action could not be completed." }, { status: 500 });
  }
}
