import { FieldValue } from "firebase-admin/firestore";
import { AccessError, requireActiveZimmedarAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { refreshPublicPages } from "@/lib/revalidation";
import { zimmedarAnnouncementSchema, zimmedarAnnouncementStatusSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin announcement publication is not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, db } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarAnnouncementSchema);
    if (!body.success) return body.response;

    const announcementRef = db.collection("announcements").doc();
    const publishedAt = new Date().toISOString();
    const expiresAt = body.data.expiresAt ? new Date(body.data.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      return jsonResponse({ error: "The announcement expiry date is invalid." }, { status: 400 });
    }
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      return jsonResponse({ error: "The announcement expiry must be in the future." }, { status: 400 });
    }

    await db.runTransaction(async (transaction) => {
      transaction.set(announcementRef, {
        mosqueId,
        title: body.data.title,
        body: body.data.body,
        priority: body.data.priority,
        status: "published",
        createdBy: uid,
        publishedAt: FieldValue.serverTimestamp(),
        ...(expiresAt ? { expiresAt: expiresAt.toISOString() } : {}),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("audit_logs").doc(), {
        actorId: uid,
        action: "announcement.published",
        targetType: "announcement",
        targetId: announcementRef.id,
        newValues: { mosqueId, title: body.data.title, priority: body.data.priority },
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("sheets_sync_queue").doc(), {
        type: "announcement_published",
        mosqueId,
        status: "pending",
        attempts: 0,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    refreshPublicPages(["/", `/mosques/${mosqueId}`]);
    return jsonResponse({
      success: true,
      announcement: {
        id: announcementRef.id,
        mosqueId,
        title: body.data.title,
        body: body.data.body,
        priority: body.data.priority,
        status: "published",
        publishedAt,
        ...(expiresAt ? { expiresAt: expiresAt.toISOString() } : {}),
      },
    });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Announcement publication failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "The announcement could not be published.") },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin announcement updates are not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, db } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarAnnouncementStatusSchema);
    if (!body.success) return body.response;

    const ref = db.collection("announcements").doc(body.data.id);
    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists) throw new AccessError("Announcement not found.", 404);
      if (snap.data()?.mosqueId !== mosqueId) {
        throw new AccessError("This announcement belongs to a different mosque.", 403);
      }
      transaction.set(ref, {
        status: body.data.status,
        ...(body.data.status === "published" ? { publishedAt: FieldValue.serverTimestamp() } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(db.collection("audit_logs").doc(), {
        actorId: uid,
        action: `announcement.${body.data.status}`,
        targetType: "announcement",
        targetId: ref.id,
        newValues: { status: body.data.status },
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    refreshPublicPages(["/", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, id: ref.id, status: body.data.status });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse(
      { error: serverErrorMessage(error, "The announcement could not be updated.") },
      { status: 500 },
    );
  }
}
