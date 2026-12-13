import { randomBytes } from "node:crypto";
import type { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { AccessError, requireAdminAccess } from "@/lib/privileged-auth";
import { canAdmin, type AdminPermission } from "@/lib/admin-permissions";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { dateKeyInMoradabad } from "@/lib/prayer";
import { adminPublishActionSchema } from "@/lib/schemas";
import { refreshPublicPages } from "@/lib/revalidation";
import { serializeRecord } from "@/lib/server-records";
import {
  deleteAnnouncementDirect,
  deleteGlobalEventDirect,
  deleteMosqueEventDirect,
  deleteMosqueFromDirectoryDirect,
  readAnnouncementsFromSheets,
  readMosqueEventsFromSheets,
  recordManagerActivityDirect,
  syncMosqueDirect,
  updateAnnouncementStatusDirect,
  writeAdminSettingsDirect,
  writeAdSettingsDirect,
  updateMosqueEventStatusDirect,
  writeAnnouncementDirect,
  writeGlobalEventDirect,
  writeNotificationDirect,
} from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Db = FirebaseFirestore.Firestore;
type AdminActionName = z.infer<typeof adminPublishActionSchema>["action"];

function permissionForAction(action: AdminActionName): AdminPermission {
  if (action === "saveMosque" || action === "deleteMosque") return "manage_mosques";
  if (action === "adminCorrectPrayerTimes" || action === "restorePrayerTimes") return "manage_prayers";
  if (action === "updateAdminSettings" || action === "updateAdSettings") return "manage_settings";
  if (action === "sendAdminNotification") return "manage_notifications";
  return "manage_content";
}

interface AuditActor {
  uid: string;
  email?: string;
  displayName?: string;
  role?: string;
}

async function audit(
  db: Db,
  actor: AuditActor,
  action: string,
  targetType: string,
  targetId: string,
  oldValues?: unknown,
  newValues?: unknown,
) {
  await db.collection("audit_logs").add({
    actorId: actor.uid,
    actorEmail: actor.email ?? null,
    actorName: actor.displayName ?? null,
    actorRole: actor.role ?? null,
    action,
    targetType,
    targetId,
    oldValues: oldValues ?? null,
    newValues: newValues ?? null,
    createdAt: FieldValue.serverTimestamp(),
  });
}

async function savePrayerSchedule(
  db: Db,
  actor: AuditActor,
  mosqueId: string,
  timings: Record<string, unknown>,
  action: string,
) {
  const actorId = actor.uid;
  const mosqueRef = db.collection("mosques").doc(mosqueId);
  const mosque = await mosqueRef.get();
  if (!mosque.exists) throw new AccessError("Mosque not found.", 404);
  const date = dateKeyInMoradabad();
  const scheduleRef = db.collection("prayer_times").doc(`${mosqueId}_${date}`);
  const schedule = await scheduleRef.get();
  const oldValues = schedule.exists ? schedule.data()?.timings ?? null : null;
  await db.runTransaction(async (transaction) => {
    transaction.set(scheduleRef, {
      mosqueId,
      date,
      timings,
      source: "mosque-verified",
      updatedBy: actorId,
      updatedByEmail: actor.email ?? null,
      updatedByName: actor.displayName ?? null,
      updatedByType: "admin",
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: schedule.exists ? schedule.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
    }, { merge: true });
    transaction.set(db.collection("prayer_update_logs").doc(), {
      mosqueId,
      date,
      oldValues,
      newValues: timings,
      updatedBy: actorId,
      updatedByEmail: actor.email ?? null,
      updatedByName: actor.displayName ?? null,
      actorType: "admin",
      status: "published",
      createdAt: FieldValue.serverTimestamp(),
    });
    transaction.set(mosqueRef, {
      lastPrayerUpdateAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  await audit(db, actor, action, "mosque", mosqueId, oldValues ? { timings: oldValues } : undefined, { date, timings });
  // Mirror immediately: a Super Admin correction must not depend on opening
  // the Sheets dashboard and running a manual synchronization later.
  const sheetsSynced = await syncMosqueDirect(mosqueId);
  await recordManagerActivityDirect({
    actorId,
    actorName: actor.displayName ?? actor.email,
    mosqueId,
    action,
    targetType: "mosque",
    targetId: mosqueId,
    details: { date, sheetsSynced },
  });
  refreshPublicPages(["/", "/mosques", `/mosques/${mosqueId}`]);
  return { mosqueId, date, timings, sheetsSynced };
}

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin admin actions are not allowed." }, { status: 403 });
  }
  try {
    const actor = await requireAdminAccess();
    const { uid, db } = actor;
    const body = await readJsonBody(request, adminPublishActionSchema, 65_536);
    if (!body.success) return body.response;
    const action = body.data;
    const permission = permissionForAction(action.action);
    if (!canAdmin(actor.permissions, permission, actor.isSuperAdmin)) {
      throw new AccessError("Your admin role does not include permission for this action.", 403);
    }

    if (action.action === "saveMosque") {
      const input = action.mosque;
      const ref = db.collection("mosques").doc(input.id);
      const existing = await ref.get();
      if (!existing.exists) {
        const duplicate = await db.collection("mosques").where("name", "==", input.name).limit(5).get();
        if (duplicate.docs.some((doc) => doc.data().address === input.address)) {
          throw new AccessError("A mosque with this exact name and address already exists.", 409);
        }
      }
      const values: Record<string, unknown> = {
        id: input.id,
        name: input.name,
        address: input.address,
        locality: input.locality,
        city: input.city,
        state: input.state,
        verified: input.verified,
        active: input.active,
        updatedBy: uid,
        updatedAt: FieldValue.serverTimestamp(),
      };
      for (const key of [
        "postalCode", "phone", "publicContactName", "publicContactPhone",
        "latitude", "longitude", "googleMapsUrl", "facilities",
        "imamName", "mutawalliName", "maktabAvailable", "maktabDetails",
        "janazahAvailable", "charpaiAvailable", "charpaiCount",
      ] as const) {
        if (!(key in input)) continue;
        const value = input[key];
        values[key] = value == null ? FieldValue.delete() : value;
      }
      await ref.set({
        ...values,
        zimmedarId: existing.exists ? existing.data()?.zimmedarId ?? null : null,
        createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      }, { merge: true });
      await audit(db, actor, existing.exists ? "mosque.updated" : "mosque.created", "mosque", input.id, existing.data(), input);
      const saved = await ref.get();
      const sheetsSynced = await syncMosqueDirect(input.id);
      refreshPublicPages(["/", "/mosques", `/mosques/${input.id}`]);
      return jsonResponse({ success: true, sheetsSynced, mosque: serializeRecord({ id: input.id, ...saved.data() }) });
    }

    if (action.action === "deleteMosque") {
      const ref = db.collection("mosques").doc(action.mosqueId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Mosque not found.", 404);
      if (typeof snap.data()?.zimmedarId === "string") {
        throw new AccessError("This mosque has an assigned Mosque Manager. Transfer or revoke that account before deletion.", 409);
      }
      await ref.delete();
      await audit(db, actor, "mosque.deleted", "mosque", action.mosqueId, snap.data());
      const sheetsSynced = await deleteMosqueFromDirectoryDirect(action.mosqueId);
      refreshPublicPages(["/", "/mosques", `/mosques/${action.mosqueId}`]);
      return jsonResponse({ success: true, mosqueId: action.mosqueId, sheetsSynced });
    }

    if (action.action === "moderateMosqueEvent") {
      const event = (await readMosqueEventsFromSheets({ includeAll: true }))
        .find((item) => item.id === action.eventId);
      if (!event) throw new AccessError("Mosque event not found.", 404);
      const updated = await updateMosqueEventStatusDirect(action.eventId, action.status);
      if (!updated) throw new AccessError("Mosque event not found.", 404);
      await audit(db, actor, `mosque_event.${action.status}`, "mosque_event", action.eventId, { status: event.status }, { status: action.status });
      await recordManagerActivityDirect({
        actorId: uid,
        actorName: actor.displayName ?? actor.email,
        mosqueId: event.mosqueId,
        action: `mosque_event.${action.status}`,
        targetType: "mosque_event",
        targetId: action.eventId,
        details: { title: event.title, status: action.status },
      });
      refreshPublicPages(["/", "/events", `/mosques/${event.mosqueId}`]);
      return jsonResponse({ success: true, sheetsSynced: true, eventId: action.eventId, status: action.status });
    }

    if (action.action === "deleteMosqueEvent") {
      const event = (await readMosqueEventsFromSheets({ includeAll: true }))
        .find((item) => item.id === action.eventId);
      if (!event) throw new AccessError("Mosque event not found.", 404);
      const deleted = await deleteMosqueEventDirect(action.eventId);
      if (!deleted) throw new AccessError("Mosque event not found.", 404);
      await audit(db, actor, "mosque_event.deleted", "mosque_event", action.eventId, event);
      await recordManagerActivityDirect({
        actorId: uid,
        actorName: actor.displayName ?? actor.email,
        mosqueId: event.mosqueId,
        action: "mosque_event.deleted",
        targetType: "mosque_event",
        targetId: action.eventId,
        details: { title: event.title },
      });
      refreshPublicPages(["/", "/events", `/mosques/${event.mosqueId}`]);
      return jsonResponse({ success: true, sheetsSynced: true, eventId: action.eventId });
    }

    if (action.action === "saveGlobalEvent") {
      const input = action.event;
      const eventId = input.id ?? `global-${randomBytes(6).toString("hex")}`;
      const ref = db.collection("global_events").doc(eventId);
      const existing = await ref.get();
      const event = {
        id: eventId,
        title: input.title,
        description: input.description,
        date: input.date,
        startTime: input.startTime,
        ...(input.endTime ? { endTime: input.endTime } : {}),
        venue: input.venue,
        city: "Moradabad",
        status: input.status,
        createdBy: existing.exists ? existing.data()?.createdBy ?? uid : uid,
        createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      await ref.set(event, { merge: true });
      await audit(db, actor, existing.exists ? "global_event.updated" : "global_event.created", "global_event", eventId, existing.data(), event);
      const now = new Date().toISOString();
      let sheetsSynced = false;
      try {
        await writeGlobalEventDirect({
          id: eventId,
          title: input.title,
          description: input.description,
          date: input.date,
          startTime: input.startTime,
          endTime: input.endTime ?? null,
          venue: input.venue,
          city: "Moradabad",
          status: input.status,
          createdBy: uid,
          createdAt: now,
          updatedAt: now,
        });
        sheetsSynced = true;
      } catch (error) {
        // The city event remains saved in its primary record; report the
        // mirror failure honestly instead of falsely claiming a Sheet save.
        console.error("Automatic city-event Sheet sync failed", error instanceof Error ? error.message : "unknown error");
      }
      refreshPublicPages(["/", "/events"]);
      return jsonResponse({ success: true, sheetsSynced, event: { ...event, createdAt: now, updatedAt: now } });
    }

    if (action.action === "deleteGlobalEvent") {
      const ref = db.collection("global_events").doc(action.eventId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Global event not found.", 404);
      await ref.delete();
      await audit(db, actor, "global_event.deleted", "global_event", action.eventId, snap.data());
      let sheetsSynced = false;
      try {
        await deleteGlobalEventDirect(action.eventId);
        sheetsSynced = true;
      } catch (error) {
        console.error("Automatic city-event Sheet deletion failed", error instanceof Error ? error.message : "unknown error");
      }
      refreshPublicPages(["/", "/events"]);
      return jsonResponse({ success: true, sheetsSynced, eventId: action.eventId });
    }

    if (action.action === "saveAnnouncement") {
      const input = action.announcement;
      const announcementId = input.id ?? `announcement-${randomBytes(6).toString("hex")}`;
      if (input.mosqueId) {
        const mosque = await db.collection("mosques").doc(input.mosqueId).get();
        if (!mosque.exists) throw new AccessError("Target mosque not found.", 404);
      }
      let expiresAt: string | undefined;
      if (input.expiresAt) {
        const parsed = new Date(input.expiresAt);
        if (Number.isNaN(parsed.getTime())) throw new AccessError("The announcement expiry date is invalid.", 400);
        if (parsed.getTime() <= Date.now()) throw new AccessError("The announcement expiry must be in the future.", 400);
        expiresAt = parsed.toISOString();
      }
      const existing = input.id
        ? (await readAnnouncementsFromSheets({ includeAll: true })).find((item) => item.id === input.id)
        : undefined;
      const alreadyPublished = existing?.status === "published";
      const publishedAt = input.status === "published"
        ? alreadyPublished && existing?.publishedAt
          ? existing.publishedAt
          : new Date().toISOString()
        : existing?.publishedAt;
      const now = new Date().toISOString();
      const saved = {
        id: announcementId,
        mosqueId: input.mosqueId ?? undefined,
        title: input.title,
        body: input.body,
        priority: input.priority,
        status: input.status,
        publishedAt: publishedAt ?? now,
        expiresAt,
        createdBy: existing?.createdBy ?? uid,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await writeAnnouncementDirect(saved);
      await audit(
        db,
        actor,
        existing ? "announcement.updated" : "announcement.created",
        "announcement",
        announcementId,
        existing,
        { title: input.title, status: input.status, mosqueId: input.mosqueId ?? null },
      );
      await recordManagerActivityDirect({
        actorId: uid,
        actorName: actor.displayName ?? actor.email,
        mosqueId: input.mosqueId ?? "city",
        action: existing ? "announcement.updated" : "announcement.created",
        targetType: "announcement",
        targetId: announcementId,
        details: { title: input.title, status: input.status, mosqueId: input.mosqueId ?? null },
      });
      refreshPublicPages([
        "/",
        "/events",
        ...(input.mosqueId ? [`/mosques/${input.mosqueId}`] : []),
        ...(existing?.mosqueId ? [`/mosques/${existing.mosqueId}`] : []),
      ]);
      return jsonResponse({
        success: true,
        sheetsSynced: true,
        announcement: serializeRecord(saved as unknown as Record<string, unknown>),
      });
    }

    if (action.action === "setAnnouncementStatus") {
      const existing = (await readAnnouncementsFromSheets({ includeAll: true }))
        .find((item) => item.id === action.announcementId);
      if (!existing) throw new AccessError("Announcement not found.", 404);
      const updated = await updateAnnouncementStatusDirect(action.announcementId, action.status);
      if (!updated) throw new AccessError("Announcement not found.", 404);
      await audit(db, actor, `announcement.${action.status}`, "announcement", action.announcementId, { status: existing.status }, { status: action.status });
      await recordManagerActivityDirect({
        actorId: uid,
        actorName: actor.displayName ?? actor.email,
        mosqueId: existing.mosqueId ?? "city",
        action: `announcement.${action.status}`,
        targetType: "announcement",
        targetId: action.announcementId,
        details: { title: existing.title, status: action.status },
      });
      refreshPublicPages(["/", "/events", ...(existing.mosqueId ? [`/mosques/${existing.mosqueId}`] : [])]);
      return jsonResponse({ success: true, sheetsSynced: true, id: action.announcementId, status: action.status });
    }

    if (action.action === "deleteAnnouncement") {
      const existing = (await readAnnouncementsFromSheets({ includeAll: true }))
        .find((item) => item.id === action.announcementId);
      if (!existing) throw new AccessError("Announcement not found.", 404);
      const deleted = await deleteAnnouncementDirect(action.announcementId);
      if (!deleted) throw new AccessError("Announcement not found.", 404);
      await audit(db, actor, "announcement.deleted", "announcement", action.announcementId, existing);
      await recordManagerActivityDirect({
        actorId: uid,
        actorName: actor.displayName ?? actor.email,
        mosqueId: existing.mosqueId ?? "city",
        action: "announcement.deleted",
        targetType: "announcement",
        targetId: action.announcementId,
        details: { title: existing.title },
      });
      refreshPublicPages(["/", "/events", ...(existing.mosqueId ? [`/mosques/${existing.mosqueId}`] : [])]);
      return jsonResponse({ success: true, sheetsSynced: true, announcementId: action.announcementId });
    }

    if (action.action === "adminCorrectPrayerTimes") {
      const result = await savePrayerSchedule(db, actor, action.mosqueId, action.timings, "prayer_times.admin_corrected");
      return jsonResponse({ success: true, ...result });
    }

    if (action.action === "restorePrayerTimes") {
      const logs = await db.collection("prayer_update_logs").where("mosqueId", "==", action.mosqueId).limit(100).get();
      const sorted = logs.docs
        .map((doc) => doc.data())
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      const previous = sorted[1]?.oldValues?.timings ?? sorted[0]?.oldValues?.timings;
      if (!previous) throw new AccessError("No previous timing snapshot is available.", 409);
      const result = await savePrayerSchedule(db, actor, action.mosqueId, previous, "prayer_times.restored");
      return jsonResponse({ success: true, ...result });
    }

    if (action.action === "updateAdminSettings") {
      const ref = db.collection("admin_settings").doc("global");
      const old = await ref.get();
      await ref.set({
        ...action.settings,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: uid,
      }, { merge: true });
      await audit(db, actor, "admin_settings.updated", "admin_settings", "global", old.data(), action.settings);
      let sheetsSynced = false;
      try {
        await writeAdminSettingsDirect(action.settings as unknown as Record<string, unknown>, uid);
        sheetsSynced = true;
      } catch (error) {
        console.error("Automatic platform-settings Sheet sync failed", error instanceof Error ? error.message : "unknown error");
      }
      return jsonResponse({ success: true, sheetsSynced });
    }

    if (action.action === "updateAdSettings") {
      const settings = {
        webEnabled: action.adsWeb,
        testMode: action.testAds,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: uid,
      };
      const batch = db.batch();
      batch.set(db.collection("admin_settings").doc("public"), {
        ads: { webEnabled: action.adsWeb, testMode: action.testAds },
      }, { merge: true });
      batch.set(db.collection("admin_settings").doc("ads"), settings, { merge: true });
      await batch.commit();
      await audit(db, actor, "advertisement_settings.updated", "admin_settings", "ads", undefined, settings);
      let sheetsSynced = false;
      try {
        await writeAdSettingsDirect({ webEnabled: action.adsWeb, testMode: action.testAds, updatedBy: uid });
        sheetsSynced = true;
      } catch (error) {
        console.error("Automatic advertising-settings Sheet sync failed", error instanceof Error ? error.message : "unknown error");
      }
      refreshPublicPages(["/", "/mosques", "/events"]);
      return jsonResponse({ success: true, sheetsSynced });
    }

    if (action.action === "sendAdminNotification") {
      let topic = "city_moradabad";
      let url = "/events";
      let targetId = "moradabad";
      if (action.audience === "mosque") {
        if (!action.mosqueId) throw new AccessError("Select a mosque for this notification.", 400);
        const mosque = await db.collection("mosques").doc(action.mosqueId).get();
        if (!mosque.exists) throw new AccessError("Target mosque not found.", 404);
        targetId = action.mosqueId;
        topic = `mosque_${action.mosqueId}`;
        url = `/mosques/${action.mosqueId}`;
      }
      const logRef = db.collection("notification_logs").doc();
      await logRef.set({
        title: action.title,
        body: action.body,
        audience: action.audience,
        targetId,
        topic,
        priority: action.priority,
        status: "sending",
        createdBy: uid,
        createdAt: FieldValue.serverTimestamp(),
      });
      try {
        const messageId = await getMessaging().send({
          topic,
          notification: { title: action.title, body: action.body },
          data: { priority: action.priority, url },
          webpush: { fcmOptions: { link: url } },
        });
        await logRef.set({ status: "accepted", messageId, acceptedAt: FieldValue.serverTimestamp() }, { merge: true });
        await audit(db, actor, "notification.sent", "notification", logRef.id, undefined, { title: action.title, audience: action.audience, targetId, messageId });
        let sheetsSynced = false;
        try {
          await writeNotificationDirect({
            id: logRef.id,
            title: action.title,
            body: action.body,
            audience: action.audience,
            targetId,
            topic,
            priority: action.priority,
            status: "accepted",
            messageId,
            createdBy: uid,
          });
          sheetsSynced = true;
        } catch (error) {
          console.error("Automatic notification Sheet sync failed", error instanceof Error ? error.message : "unknown error");
        }
        return jsonResponse({ success: true, sheetsSynced, notificationId: logRef.id, messageId, status: "accepted" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "FCM delivery failed.";
        await logRef.set({ status: "failed", error: message, failedAt: FieldValue.serverTimestamp() }, { merge: true });
        try {
          await writeNotificationDirect({
            id: logRef.id,
            title: action.title,
            body: action.body,
            audience: action.audience,
            targetId,
            topic,
            priority: action.priority,
            status: "failed",
            error: message.slice(0, 500),
            createdBy: uid,
          });
        } catch (sheetError) {
          console.error("Automatic failed-notification Sheet sync failed", sheetError instanceof Error ? sheetError.message : "unknown error");
        }
        const safeDetail = message.split("\n").filter((line) => !line.toLowerCase().includes("private_key")).join(" ").slice(0, 300);
        return jsonResponse({
          error: `The notification log was saved, but Firebase Cloud Messaging did not accept the message. Check that FCM is enabled and the server service account may send messages. Detail: ${safeDetail}`,
          notificationId: logRef.id,
          status: "failed",
        }, { status: 502 });
      }
    }

    return jsonResponse({ error: "Unsupported administrator action." }, { status: 400 });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Admin publish action failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "The administrator action could not be completed.") },
      { status: 500 },
    );
  }
}
