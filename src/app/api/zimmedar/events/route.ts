import { FieldValue } from "firebase-admin/firestore";
import { AccessError, requireActiveZimmedarAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { refreshPublicPages } from "@/lib/revalidation";
import { zimmedarEventSchema, zimmedarEventStatusSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin event publication is not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, db } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarEventSchema);
    if (!body.success) return body.response;

    const eventRef = db.collection("mosque_events").doc();
    const event = {
      title: body.data.title,
      description: body.data.description,
      date: body.data.date,
      startTime: body.data.startTime,
      ...(body.data.endTime ? { endTime: body.data.endTime } : {}),
      venue: body.data.venue,
      mosqueId,
      status: "published" as const,
    };

    await db.runTransaction(async (transaction) => {
      transaction.set(eventRef, {
        ...event,
        createdBy: uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("audit_logs").doc(), {
        actorId: uid,
        action: "mosque_event.published",
        targetType: "mosque_event",
        targetId: eventRef.id,
        newValues: { mosqueId, title: event.title, date: event.date },
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("sheets_sync_queue").doc(), {
        type: "mosque_event_published",
        mosqueId,
        status: "pending",
        attempts: 0,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    refreshPublicPages(["/", "/events", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, event: { id: eventRef.id, ...event } });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Mosque event publication failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "The mosque event could not be published.") },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin event updates are not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, db } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarEventStatusSchema);
    if (!body.success) return body.response;

    const ref = db.collection("mosque_events").doc(body.data.id);
    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists) throw new AccessError("Mosque event not found.", 404);
      if (snap.data()?.mosqueId !== mosqueId) {
        throw new AccessError("This event belongs to a different mosque.", 403);
      }
      transaction.set(ref, {
        status: body.data.status,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(db.collection("audit_logs").doc(), {
        actorId: uid,
        action: `mosque_event.${body.data.status}`,
        targetType: "mosque_event",
        targetId: ref.id,
        newValues: { status: body.data.status },
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    refreshPublicPages(["/", "/events", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, id: ref.id, status: body.data.status });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse(
      { error: serverErrorMessage(error, "The mosque event could not be updated.") },
      { status: 500 },
    );
  }
}
