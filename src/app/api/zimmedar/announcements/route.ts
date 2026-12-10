import { randomBytes } from "node:crypto";
import { AccessError, requireActiveZimmedarAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { refreshPublicPages } from "@/lib/revalidation";
import { zimmedarAnnouncementSchema, zimmedarAnnouncementStatusSchema } from "@/lib/schemas";
import {
  readAnnouncementsFromSheets,
  recordManagerActivityDirect,
  SheetsSyncError,
  updateAnnouncementStatusDirect,
  writeAnnouncementDirect,
} from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function managerName(profile: FirebaseFirestore.DocumentData | undefined) {
  return typeof profile?.displayName === "string" && profile.displayName.trim()
    ? profile.displayName.trim()
    : "Mosque Manager";
}

/**
 * Publishes a mosque announcement directly to the operational Google Sheet.
 * There is no Firestore announcement document and no secondary approval/sync
 * gate: the verified manager's assigned mosque is the only target.
 */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin announcement publication is not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, profile } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarAnnouncementSchema);
    if (!body.success) return body.response;

    const publishedAt = new Date().toISOString();
    const expiresAt = body.data.expiresAt ? new Date(body.data.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      return jsonResponse({ error: "The announcement expiry date is invalid." }, { status: 400 });
    }
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      return jsonResponse({ error: "The announcement expiry must be in the future." }, { status: 400 });
    }

    const id = `announcement-${randomBytes(8).toString("hex")}`;
    await writeAnnouncementDirect({
      id,
      mosqueId,
      title: body.data.title,
      body: body.data.body,
      priority: body.data.priority,
      status: "published",
      publishedAt,
      expiresAt: expiresAt?.toISOString() ?? null,
      createdBy: uid,
      createdAt: publishedAt,
      updatedAt: publishedAt,
    });
    await recordManagerActivityDirect({
      actorId: uid,
      actorName: managerName(profile),
      mosqueId,
      action: "announcement.published",
      targetType: "announcement",
      targetId: id,
      details: { title: body.data.title, priority: body.data.priority },
    });

    refreshPublicPages(["/", `/mosques/${mosqueId}`]);
    return jsonResponse({
      success: true,
      sheetsSynced: true,
      announcement: {
        id,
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
    if (error instanceof SheetsSyncError) return jsonResponse({ error: error.message, sheetsSynced: false }, { status: error.status });
    console.error("Announcement publication failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "The announcement could not be written to Google Sheets."), sheetsSynced: false },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin announcement updates are not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, profile } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarAnnouncementStatusSchema);
    if (!body.success) return body.response;

    const announcement = (await readAnnouncementsFromSheets({ mosqueId, includeAll: true }))
      .find((item) => item.id === body.data.id);
    if (!announcement) throw new AccessError("Announcement not found.", 404);
    if (announcement.mosqueId && announcement.mosqueId !== mosqueId) {
      throw new AccessError("This announcement belongs to a different mosque.", 403);
    }

    const updated = await updateAnnouncementStatusDirect(body.data.id, body.data.status);
    if (!updated) throw new AccessError("Announcement not found.", 404);
    await recordManagerActivityDirect({
      actorId: uid,
      actorName: managerName(profile),
      mosqueId,
      action: `announcement.${body.data.status}`,
      targetType: "announcement",
      targetId: body.data.id,
      details: { title: announcement.title, status: body.data.status },
    });
    refreshPublicPages(["/", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, sheetsSynced: true, id: body.data.id, status: body.data.status });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    if (error instanceof SheetsSyncError) return jsonResponse({ error: error.message, sheetsSynced: false }, { status: error.status });
    return jsonResponse(
      { error: serverErrorMessage(error, "The announcement could not be updated."), sheetsSynced: false },
      { status: 500 },
    );
  }
}
