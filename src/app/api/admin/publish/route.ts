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
    transaction.set(db.collection("sheets_sync_queue").doc(), {
      type: "prayer_update",
      mosqueId,
      status: "pending",
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  await audit(db, actor, action, "mosque", mosqueId, oldValues ? { timings: oldValues } : undefined, { date, timings });
  refreshPublicPages(["/", "/mosques", `/mosques/${mosqueId}`]);
  return { mosqueId, date, timings };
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
      for (const key of ["postalCode", "phone", "latitude", "longitude", "googleMapsUrl", "facilities"] as const) {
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
      refreshPublicPages(["/", "/mosques", `/mosques/${input.id}`]);
      return jsonResponse({ success: true, mosque: serializeRecord({ id: input.id, ...saved.data() }) });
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
      refreshPublicPages(["/", "/mosques", `/mosques/${action.mosqueId}`]);
      return jsonResponse({ success: true, mosqueId: action.mosqueId });
    }

    if (action.action === "moderateMosqueEvent") {
      const ref = db.collection("mosque_events").doc(action.eventId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Mosque event not found.", 404);
      await ref.set({
        status: action.status,
        moderatedBy: uid,
        moderatedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await audit(db, actor, `mosque_event.${action.status}`, "mosque_event", action.eventId, { status: snap.data()?.status }, { status: action.status });
      refreshPublicPages(["/", "/events", `/mosques/${snap.data()?.mosqueId ?? ""}`]);
      return jsonResponse({ success: true, eventId: action.eventId, status: action.status });
    }

    if (action.action === "deleteMosqueEvent") {
      const ref = db.collection("mosque_events").doc(action.eventId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Mosque event not found.", 404);
      await ref.delete();
      await audit(db, actor, "mosque_event.deleted", "mosque_event", action.eventId, snap.data());
      refreshPublicPages(["/", "/events", `/mosques/${snap.data()?.mosqueId ?? ""}`]);
      return jsonResponse({ success: true, eventId: action.eventId });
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
      refreshPublicPages(["/", "/events"]);
      return jsonResponse({ success: true, event: { ...event, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } });
    }

    if (action.action === "deleteGlobalEvent") {
      const ref = db.collection("global_events").doc(action.eventId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Global event not found.", 404);
      await ref.delete();
      await audit(db, actor, "global_event.deleted", "global_event", action.eventId, snap.data());
      refreshPublicPages(["/", "/events"]);
      return jsonResponse({ success: true, eventId: action.eventId });
    }

    if (action.action === "saveAnnouncement") {
      const input = action.announcement;
      const announcementId = input.id ?? `announcement-${randomBytes(6).toString("hex")}`;
      const ref = db.collection("announcements").doc(announcementId);
      const existing = await ref.get();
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
      const existingData = existing.data();
      const alreadyPublished = existingData?.status === "published";
      const publishedAt = input.status === "published"
        ? alreadyPublished && existingData?.publishedAt
          ? existingData.publishedAt
          : new Date().toISOString()
        : existingData?.publishedAt;
      const values: Record<string, unknown> = {
        id: announcementId,
        title: input.title,
        body: input.body,
        priority: input.priority,
        status: input.status,
        createdBy: existingData?.createdBy ?? uid,
        createdAt: existingData?.createdAt ?? FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: uid,
        mosqueId: input.mosqueId ? input.mosqueId : FieldValue.delete(),
        expiresAt: expiresAt ? expiresAt : FieldValue.delete(),
        publishedAt: publishedAt ? publishedAt : FieldValue.delete(),
      };
      await ref.set(values, { merge: true });
      await audit(
        db,
        actor,
        existing.exists ? "announcement.updated" : "announcement.created",
        "announcement",
        announcementId,
        existingData,
        { title: input.title, status: input.status, mosqueId: input.mosqueId ?? null },
      );
      refreshPublicPages([
        "/",
        "/events",
        ...(input.mosqueId ? [`/mosques/${input.mosqueId}`] : []),
        ...(typeof existingData?.mosqueId === "string" ? [`/mosques/${existingData.mosqueId}`] : []),
      ]);
      const saved = await ref.get();
      return jsonResponse({ success: true, announcement: serializeRecord({ id: announcementId, ...saved.data() }) });
    }

    if (action.action === "setAnnouncementStatus") {
      const ref = db.collection("announcements").doc(action.announcementId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Announcement not found.", 404);
      const data = snap.data() ?? {};
      const publishedAt = action.status === "published" && data.status !== "published"
        ? new Date().toISOString()
        : data.publishedAt;
      await ref.set({
        status: action.status,
        ...(publishedAt ? { publishedAt } : {}),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: uid,
      }, { merge: true });
      await audit(db, actor, `announcement.${action.status}`, "announcement", action.announcementId, { status: data.status }, { status: action.status });
      refreshPublicPages(["/", "/events", ...(typeof data.mosqueId === "string" ? [`/mosques/${data.mosqueId}`] : [])]);
      return jsonResponse({ success: true, id: action.announcementId, status: action.status });
    }

    if (action.action === "deleteAnnouncement") {
      const ref = db.collection("announcements").doc(action.announcementId);
      const snap = await ref.get();
      if (!snap.exists) throw new AccessError("Announcement not found.", 404);
      const data = snap.data() ?? {};
      await ref.delete();
      await audit(db, actor, "announcement.deleted", "announcement", action.announcementId, data);
      refreshPublicPages(["/", "/events", ...(typeof data.mosqueId === "string" ? [`/mosques/${data.mosqueId}`] : [])]);
      return jsonResponse({ success: true, announcementId: action.announcementId });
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
      return jsonResponse({ success: true });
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
      refreshPublicPages(["/", "/mosques", "/events"]);
      return jsonResponse({ success: true });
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
        return jsonResponse({ success: true, notificationId: logRef.id, messageId, status: "accepted" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "FCM delivery failed.";
        await logRef.set({ status: "failed", error: message, failedAt: FieldValue.serverTimestamp() }, { merge: true });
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
