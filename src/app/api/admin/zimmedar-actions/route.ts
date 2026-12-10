import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  ADMIN_SESSION_COOKIE,
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
} from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { zimmedarAdminActionSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class ActionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function requireSuperAdmin() {
  const auth = getFirebaseAdminAuth();
  if (!auth) return null;
  const session = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!session) return null;
  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified || user.customClaims?.role !== "superAdmin") return null;
    return { uid: user.uid };
  } catch {
    return null;
  }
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

  const actor = await requireSuperAdmin();
  if (!actor) {
    return jsonResponse({ error: "Verified Super Admin access is required." }, { status: 403 });
  }

  const body = await readJsonBody(request, zimmedarAdminActionSchema);
  if (!body.success) return body.response;

  try {
    if (body.data.action === "setStatus") {
      const { uid, status } = body.data;
      const userRef = db.collection("users").doc(uid);
      const snap = await userRef.get();
      if (!snap.exists) throw new ActionError("Zimmedar user not found.", 404);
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
        actorId: actor.uid,
        action: `zimmedar.${status}`,
        targetType: "user",
        targetId: uid,
        oldValues: { status: data.status ?? null },
        newValues: { status },
        createdAt: FieldValue.serverTimestamp(),
      });
      return jsonResponse({ success: true, status });
    }

    const { requestId, decision, reason } = body.data;
    const requestRef = db.collection("zimmedar_requests").doc(requestId);

    if (decision === "approved") {
      const initial = await requestRef.get();
      if (!initial.exists) throw new ActionError("Zimmedar request not found.", 404);
      const initialData = initial.data()!;
      if (typeof initialData.ownerUid !== "string" || typeof initialData.email !== "string") {
        throw new ActionError("The applicant account details are incomplete.", 409);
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
        return jsonResponse({ success: true, status: decision, mosqueId: initialData.mosqueId });
      }
    }

    const mosqueId = decision === "approved" ? `mcm-mbd-${randomBytes(5).toString("hex")}` : null;
    let ownerUid = "";

    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(requestRef);
      if (!snap.exists) throw new ActionError("Zimmedar request not found.", 404);
      const data = snap.data()!;
      if (data.status !== "pending" && data.status !== "evidence-requested") {
        throw new ActionError("This request has already reached a final decision.", 409);
      }
      if (decision === "approved" && data.emailVerified !== true) {
        throw new ActionError("The applicant email must be verified before approval.", 409);
      }
      ownerUid = typeof data.ownerUid === "string" ? data.ownerUid : "";
      if (!ownerUid) throw new ActionError("The applicant account is missing.", 409);

      if (decision === "approved" && mosqueId) {
        transaction.set(db.collection("mosques").doc(mosqueId), {
          id: mosqueId,
          name: data.mosqueName,
          address: data.mosqueAddress,
          locality: data.locality ?? "",
          city: data.city ?? "Moradabad",
          state: data.state ?? "Uttar Pradesh",
          phone: data.mosqueOfficialPhone ?? null,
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
        transaction.set(db.collection("sheets_sync_queue").doc(), {
          type: "create_mosque_workbook",
          mosqueId,
          status: "pending",
          attempts: 0,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      transaction.set(requestRef, {
        status: decision,
        reviewedBy: actor.uid,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewNote: reason,
        mosqueId,
      }, { merge: true });
      transaction.set(db.collection("verification_history").doc(), {
        requestId,
        decision,
        note: reason,
        actorId: actor.uid,
        ownerUid,
        mosqueId,
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("audit_logs").doc(), {
        actorId: actor.uid,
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
    }

    return jsonResponse({ success: true, status: decision, mosqueId });
  } catch (error) {
    if (error instanceof ActionError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Zimmedar admin action failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "The Zimmedar action could not be completed." }, { status: 500 });
  }
}
