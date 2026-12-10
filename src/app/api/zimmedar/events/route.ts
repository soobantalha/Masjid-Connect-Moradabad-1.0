import { randomBytes } from "node:crypto";
import { AccessError, requireActiveZimmedarAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { refreshPublicPages } from "@/lib/revalidation";
import { zimmedarEventSchema, zimmedarEventStatusSchema } from "@/lib/schemas";
import {
  readMosqueEventsFromSheets,
  recordManagerActivityDirect,
  SheetsSyncError,
  updateMosqueEventStatusDirect,
  writeMosqueEventDirect,
} from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function managerName(profile: FirebaseFirestore.DocumentData | undefined) {
  return typeof profile?.displayName === "string" && profile.displayName.trim()
    ? profile.displayName.trim()
    : "Mosque Manager";
}

/** Writes the event straight to the manager event worksheet. */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin event publication is not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, profile } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarEventSchema);
    if (!body.success) return body.response;

    const now = new Date().toISOString();
    const id = `event-${randomBytes(8).toString("hex")}`;
    const event = {
      id,
      title: body.data.title,
      description: body.data.description,
      date: body.data.date,
      startTime: body.data.startTime,
      ...(body.data.endTime ? { endTime: body.data.endTime } : {}),
      venue: body.data.venue,
      mosqueId,
      status: "published" as const,
    };
    await writeMosqueEventDirect({ ...event, createdBy: uid, createdAt: now, updatedAt: now });
    await recordManagerActivityDirect({
      actorId: uid,
      actorName: managerName(profile),
      mosqueId,
      action: "mosque_event.published",
      targetType: "mosque_event",
      targetId: id,
      details: { title: event.title, date: event.date },
    });

    refreshPublicPages(["/", "/events", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, sheetsSynced: true, event });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    if (error instanceof SheetsSyncError) return jsonResponse({ error: error.message, sheetsSynced: false }, { status: error.status });
    console.error("Mosque event publication failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "The event could not be written to Google Sheets."), sheetsSynced: false },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin event updates are not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, profile } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarEventStatusSchema);
    if (!body.success) return body.response;

    const event = (await readMosqueEventsFromSheets({ mosqueId, includeAll: true }))
      .find((item) => item.id === body.data.id);
    if (!event) throw new AccessError("Event not found.", 404);
    if (event.mosqueId !== mosqueId) {
      throw new AccessError("This event belongs to a different mosque.", 403);
    }
    const updated = await updateMosqueEventStatusDirect(body.data.id, body.data.status);
    if (!updated) throw new AccessError("Event not found.", 404);
    await recordManagerActivityDirect({
      actorId: uid,
      actorName: managerName(profile),
      mosqueId,
      action: `mosque_event.${body.data.status}`,
      targetType: "mosque_event",
      targetId: body.data.id,
      details: { title: event.title, status: body.data.status },
    });
    refreshPublicPages(["/", "/events", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, sheetsSynced: true, id: body.data.id, status: body.data.status });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    if (error instanceof SheetsSyncError) return jsonResponse({ error: error.message, sheetsSynced: false }, { status: error.status });
    return jsonResponse(
      { error: serverErrorMessage(error, "The event status could not be updated."), sheetsSynced: false },
      { status: 500 },
    );
  }
}
