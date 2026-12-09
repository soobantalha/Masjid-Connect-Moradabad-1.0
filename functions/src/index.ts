import { setGlobalOptions } from "firebase-functions/v2";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { randomBytes, createHash } from "node:crypto";
import { Actor, audit, auth, cleanString, clock, currentMoradabadDate, db, FieldValue, isoDate, messaging, notifyZimmedarDevices, optionalString, requireActiveZimmedarAccount, requireSuperAdmin, requireZimmedar, sendTopicNotification, Timestamp, validateTimings } from "./lib/admin";

setGlobalOptions({ region: "asia-south1", maxInstances: 20, memory: "512MiB", timeoutSeconds: 120 });

const CITY_TOPIC = "city_moradabad";

export const reviewZimmedar = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const requestId = cleanString(request.data?.requestId, "requestId", 3, 128);
  const decision = cleanString(request.data?.decision, "decision", 3, 30);
  const note = optionalString(request.data?.reason, 1500);
  if (!["approved", "rejected", "evidence-requested"].includes(decision)) throw new HttpsError("invalid-argument", "Unsupported review decision.");
  const requestRef = db.collection("zimmedar_requests").doc(requestId);
  const snap = await requestRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Zimmedar request not found.");
  const data = snap.data()!;
  if (data.status !== "pending" && data.status !== "evidence-requested") throw new HttpsError("failed-precondition", "This request has already reached a final decision.");
  if (decision === "approved" && data.emailVerified !== true) throw new HttpsError("failed-precondition", "The applicant email must be verified before approval.");

  let mosqueId: string | null = null;
  if (decision === "approved") {
    // Approval requires a verified Firebase email that still matches the
    // account. No phone/SMS authentication path can activate a Zimmedar.
    if (!data.email) throw new HttpsError("failed-precondition", "The applicant's verified email address is required before approval.");
    const authUser = await auth.getUser(data.ownerUid);
    if (!authUser.emailVerified) throw new HttpsError("failed-precondition", "The applicant's email address is not verified.");
    if (authUser.email?.toLowerCase() !== String(data.email).toLowerCase()) {
      throw new HttpsError("failed-precondition", "The request email no longer matches the Firebase Auth account.");
    }
    mosqueId = `mcm-mbd-${randomBytes(5).toString("hex")}`;
    const batch = db.batch();
    batch.set(db.collection("mosques").doc(mosqueId), {
      id: mosqueId,
      name: data.mosqueName,
      address: data.mosqueAddress,
      locality: data.locality ?? "",
      city: data.city ?? "Moradabad",
      state: data.state ?? "Uttar Pradesh",
      phone: data.mosqueOfficialPhone ?? null,
      verified: true,
      active: true,
      zimmedarId: data.ownerUid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.set(db.collection("users").doc(data.ownerUid), {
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
    batch.set(db.collection("sheets_sync_queue").doc(), {
      type: "create_mosque_workbook",
      mosqueId,
      status: "pending",
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    await batch.commit();
    await auth.setCustomUserClaims(data.ownerUid, { role: "zimmedar", mosqueId });
  }

  await requestRef.set({ status: decision, reviewedBy: actor.uid, reviewedAt: FieldValue.serverTimestamp(), reviewNote: note, mosqueId }, { merge: true });
  await db.collection("verification_history").add({ requestId, decision, note, actorId: actor.uid, ownerUid: data.ownerUid, mosqueId, createdAt: FieldValue.serverTimestamp() });
  await audit(actor.uid, `zimmedar.${decision}`, "zimmedar_request", requestId, { status: data.status }, { status: decision, mosqueId });
  return { success: true, status: decision, mosqueId };
});

export const setZimmedarAccountStatus = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const uid = cleanString(request.data?.uid, "uid", 3, 128);
  const status = cleanString(request.data?.status, "status", 3, 30);
  if (!["active", "suspended", "revoked", "reverification-required"].includes(status)) throw new HttpsError("invalid-argument", "Unsupported account status.");
  const userRef = db.collection("users").doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Zimmedar user not found.");
  const data = snap.data()!;
  await userRef.set({ status, updatedAt: FieldValue.serverTimestamp(), statusChangedBy: actor.uid }, { merge: true });
  if (status === "active") {
    if (!data.mosqueId) throw new HttpsError("failed-precondition", "The account has no assigned mosque.");
    await auth.setCustomUserClaims(uid, { role: "zimmedar", mosqueId: data.mosqueId });
  } else {
    await auth.setCustomUserClaims(uid, {});
    await auth.revokeRefreshTokens(uid);
  }
  await audit(actor.uid, `zimmedar.${status}`, "user", uid, { status: data.status }, { status });
  return { success: true };
});

export const transferZimmedarResponsibility = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const fromUid = cleanString(request.data?.fromUid, "fromUid", 3, 128);
  const toUid = cleanString(request.data?.toUid, "toUid", 3, 128);
  const mosqueId = cleanString(request.data?.mosqueId, "mosqueId", 3, 128);
  const [fromSnap, toSnap, mosqueSnap] = await Promise.all([
    db.collection("users").doc(fromUid).get(),
    db.collection("users").doc(toUid).get(),
    db.collection("mosques").doc(mosqueId).get(),
  ]);
  if (!fromSnap.exists || !toSnap.exists || !mosqueSnap.exists) throw new HttpsError("not-found", "Source user, destination user or mosque was not found.");
  if (fromSnap.data()?.mosqueId !== mosqueId) throw new HttpsError("failed-precondition", "The source Zimmedar is not assigned to this mosque.");
  const batch = db.batch();
  batch.set(db.collection("users").doc(fromUid), { status: "transferred", mosqueId, transferredAt: FieldValue.serverTimestamp() }, { merge: true });
  batch.set(db.collection("users").doc(toUid), { role: "zimmedar", status: "active", mosqueId, approvedAt: FieldValue.serverTimestamp(), nextVerificationAt: Timestamp.fromDate(new Date(Date.now() + 365 * 86400000)) }, { merge: true });
  batch.set(db.collection("mosques").doc(mosqueId), { zimmedarId: toUid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await batch.commit();
  await Promise.all([auth.setCustomUserClaims(fromUid, {}), auth.setCustomUserClaims(toUid, { role: "zimmedar", mosqueId }), auth.revokeRefreshTokens(fromUid)]);
  await audit(actor.uid, "zimmedar.responsibility_transferred", "mosque", mosqueId, { zimmedarId: fromUid }, { zimmedarId: toUid });
  return { success: true };
});

export const saveMosque = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const input = request.data?.mosque;
  if (!input || typeof input !== "object") throw new HttpsError("invalid-argument", "Mosque data is required.");
  const id = cleanString(input.id, "mosque.id", 3, 128);
  if (!/^[a-z0-9-]+$/.test(id)) throw new HttpsError("invalid-argument", "Mosque ID may only contain lowercase letters, numbers and hyphens.");
  const latitude = input.latitude == null ? null : Number(input.latitude);
  const longitude = input.longitude == null ? null : Number(input.longitude);
  if ((latitude != null && (latitude < -90 || latitude > 90)) || (longitude != null && (longitude < -180 || longitude > 180))) throw new HttpsError("invalid-argument", "Invalid coordinates.");
  const data = {
    id,
    name: cleanString(input.name, "mosque.name", 2, 180),
    address: cleanString(input.address, "mosque.address", 8, 500),
    locality: cleanString(input.locality, "mosque.locality", 2, 150),
    city: cleanString(input.city, "city", 2, 100),
    state: cleanString(input.state, "state", 2, 100),
    postalCode: optionalString(input.postalCode, 12),
    phone: optionalString(input.phone, 25),
    googleMapsUrl: optionalString(input.googleMapsUrl, 1000),
    latitude,
    longitude,
    verified: input.verified === true,
    active: input.active !== false,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (data.googleMapsUrl && !data.googleMapsUrl.startsWith("https://")) throw new HttpsError("invalid-argument", "Maps URL must use HTTPS.");
  const ref = db.collection("mosques").doc(id);
  const before = await ref.get();
  if (!before.exists) {
    const duplicate = await db.collection("mosques").where("name", "==", data.name).where("address", "==", data.address).limit(1).get();
    if (!duplicate.empty) throw new HttpsError("already-exists", "A mosque with this exact name and address already exists.");
  }
  await ref.set({ ...data, createdAt: before.exists ? before.data()?.createdAt : FieldValue.serverTimestamp() }, { merge: true });
  await audit(actor.uid, before.exists ? "mosque.updated" : "mosque.created", "mosque", id, before.data(), data);
  return { success: true, mosqueId: id };
});

export const updatePrayerTimes = onCall(async (request) => {
  const actor = requireZimmedar(request);
  await requireActiveZimmedarAccount(actor);
  const result = await savePrayerSchedule(actor, actor.mosqueId!, request.data?.timings, request.data?.date, "zimmedar");
  if (request.data?.notifyVisitors !== false) {
    const messageId = await sendTopicNotification({ title: "Prayer timings updated", body: "The mosque has published its latest Azaan and Jamaat schedule.", topic: `mosque_${actor.mosqueId}`, url: `/mosques/${actor.mosqueId}`, tag: `timings-${result.scheduleId}` });
    await db.collection("notification_logs").add({ title: "Prayer timings updated", audience: "mosque", targetId: actor.mosqueId, topic: `mosque_${actor.mosqueId}`, messageId, status: "accepted", createdBy: actor.uid, createdAt: FieldValue.serverTimestamp() });
  }
  return result;
});

export const adminCorrectPrayerTimes = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const mosqueId = cleanString(request.data?.mosqueId, "mosqueId", 3, 128);
  return savePrayerSchedule(actor, mosqueId, request.data?.timings, request.data?.date, "super-admin");
});

async function savePrayerSchedule(actor: Actor, mosqueId: string, input: unknown, dateInput: unknown, actorType: string) {
  const timings = validateTimings(input);
  const date = dateInput ? isoDate(dateInput) : currentMoradabadDate();
  const scheduleId = `${mosqueId}_${date}`;
  const scheduleRef = db.collection("prayer_times").doc(scheduleId);
  const oldSnap = await scheduleRef.get();
  const oldValues = oldSnap.exists ? oldSnap.data() : null;
  await scheduleRef.set({
    mosqueId,
    date,
    timings,
    source: "mosque-verified",
    updatedBy: actor.uid,
    updatedByType: actorType,
    updatedAt: FieldValue.serverTimestamp(),
    createdAt: oldSnap.exists ? oldSnap.data()?.createdAt : FieldValue.serverTimestamp(),
  }, { merge: true });
  await db.collection("prayer_update_logs").add({ mosqueId, date, oldValues, newValues: timings, updatedBy: actor.uid, actorType, status: "published", createdAt: FieldValue.serverTimestamp() });
  await db.collection("mosques").doc(mosqueId).set({ lastPrayerUpdateAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await audit(actor.uid, "prayer_times.updated", "mosque", mosqueId, oldValues, { date, timings });
  await db.collection("sheets_sync_queue").add({ type: "prayer_update", mosqueId, status: "pending", attempts: 0, createdAt: FieldValue.serverTimestamp() });
  return { success: true, scheduleId };
}

export const restorePrayerTimes = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const mosqueId = cleanString(request.data?.mosqueId, "mosqueId", 3, 128);
  const snapshotId = optionalString(request.data?.snapshotId, 128);
  let logSnap;
  if (snapshotId) {
    const doc = await db.collection("prayer_update_logs").doc(snapshotId).get();
    if (!doc.exists) throw new HttpsError("not-found", "Timing snapshot not found.");
    logSnap = doc;
  } else {
    const query = await db.collection("prayer_update_logs").where("mosqueId", "==", mosqueId).orderBy("createdAt", "desc").limit(2).get();
    if (query.docs.length < 2) throw new HttpsError("failed-precondition", "No previous timing snapshot is available.");
    logSnap = query.docs[1];
  }
  const previous = logSnap.data()?.oldValues?.timings;
  if (!previous) throw new HttpsError("failed-precondition", "The selected log has no restorable timings.");
  const result = await savePrayerSchedule(actor, mosqueId, previous, request.data?.date, "super-admin-restore");
  await audit(actor.uid, "prayer_times.restored", "mosque", mosqueId, undefined, { restoredFromLog: logSnap.id });
  return { ...result, restoredFromLog: logSnap.id };
});

export const createMosqueEvent = onCall(async (request) => {
  const actor = requireZimmedar(request);
  await requireActiveZimmedarAccount(actor);
  const input = request.data ?? {};
  const event = {
    title: cleanString(input.title, "title", 3, 180),
    description: cleanString(input.description, "description", 3, 2000),
    date: isoDate(input.date),
    startTime: clock(input.startTime, "startTime"),
    endTime: clock(input.endTime, "endTime", true),
    venue: cleanString(input.venue, "venue", 2, 300),
    mosqueId: actor.mosqueId,
    status: "published",
    createdBy: actor.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  const ref = await db.collection("mosque_events").add(event);
  await audit(actor.uid, "mosque_event.created", "mosque_event", ref.id, undefined, event);
  return { success: true, eventId: ref.id };
});

export const moderateMosqueEvent = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const eventId = cleanString(request.data?.eventId, "eventId", 3, 128);
  const status = cleanString(request.data?.status, "status", 3, 20);
  if (!["published", "archived", "draft"].includes(status)) throw new HttpsError("invalid-argument", "Unsupported event status.");
  await db.collection("mosque_events").doc(eventId).set({ status, moderatedBy: actor.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await audit(actor.uid, `mosque_event.${status}`, "mosque_event", eventId);
  return { success: true };
});

export const saveGlobalEvent = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const input = request.data?.event ?? request.data ?? {};
  const eventId = input.id ? cleanString(input.id, "event.id", 3, 128) : `global-${randomBytes(6).toString("hex")}`;
  const event = {
    id: eventId,
    title: cleanString(input.title, "title", 3, 180),
    description: cleanString(input.description, "description", 3, 2500),
    date: isoDate(input.date),
    startTime: clock(input.startTime, "startTime"),
    endTime: clock(input.endTime, "endTime", true),
    venue: cleanString(input.venue, "venue", 2, 300),
    city: "Moradabad",
    status: input.status === "draft" ? "draft" : "published",
    createdBy: actor.uid,
    updatedAt: FieldValue.serverTimestamp(),
  };
  const ref = db.collection("global_events").doc(eventId);
  const before = await ref.get();
  await ref.set({ ...event, createdAt: before.exists ? before.data()?.createdAt : FieldValue.serverTimestamp() }, { merge: true });
  await audit(actor.uid, before.exists ? "global_event.updated" : "global_event.created", "global_event", eventId, before.data(), event);
  return { success: true, eventId };
});

export const deleteGlobalEvent = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const eventId = cleanString(request.data?.eventId, "eventId", 3, 128);
  await db.collection("global_events").doc(eventId).delete();
  await audit(actor.uid, "global_event.deleted", "global_event", eventId);
  return { success: true };
});

export const publishAnnouncement = onCall(async (request) => {
  const actor = requireZimmedar(request);
  await requireActiveZimmedarAccount(actor);
  const input = request.data ?? {};
  const priority = cleanString(input.priority ?? "normal", "priority", 3, 20);
  if (!["normal", "important", "emergency"].includes(priority)) throw new HttpsError("invalid-argument", "Invalid priority.");
  const announcement = {
    mosqueId: actor.mosqueId,
    title: cleanString(input.title, "title", 3, 180),
    body: cleanString(input.body, "body", 3, 1000),
    priority,
    status: "published",
    createdBy: actor.uid,
    publishedAt: FieldValue.serverTimestamp(),
  };
  const ref = await db.collection("announcements").add(announcement);
  const messageId = await sendTopicNotification({ title: announcement.title, body: announcement.body, topic: `mosque_${actor.mosqueId}`, url: `/mosques/${actor.mosqueId}`, priority, tag: `announcement-${ref.id}` });
  await db.collection("notification_logs").add({ ...announcement, channel: "fcm-topic", topic: `mosque_${actor.mosqueId}`, messageId, status: "accepted", createdAt: FieldValue.serverTimestamp() });
  return { success: true, announcementId: ref.id, messageId };
});

export const sendAdminNotification = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const input = request.data ?? {};
  const title = cleanString(input.title, "title", 3, 150);
  const body = cleanString(input.body, "body", 3, 500);
  const audience = cleanString(input.audience, "audience", 3, 20);
  const priority = cleanString(input.priority ?? "normal", "priority", 3, 20);
  let topic = CITY_TOPIC;
  let url = "/events";
  let targetId = "moradabad";
  if (audience === "mosque") {
    targetId = cleanString(input.mosqueId, "mosqueId", 3, 128);
    const mosque = await db.collection("mosques").doc(targetId).get();
    if (!mosque.exists) throw new HttpsError("not-found", "Target mosque not found.");
    topic = `mosque_${targetId}`;
    url = `/mosques/${targetId}`;
  } else if (audience !== "city") throw new HttpsError("invalid-argument", "Unsupported notification audience.");
  const logRef = await db.collection("notification_logs").add({ title, body, audience, targetId, topic, priority, status: "sending", createdBy: actor.uid, createdAt: FieldValue.serverTimestamp() });
  try {
    const messageId = await sendTopicNotification({ title, body, topic, url, priority, tag: logRef.id });
    await logRef.set({ status: "accepted", messageId, acceptedAt: FieldValue.serverTimestamp() }, { merge: true });
    await audit(actor.uid, "notification.sent", "notification", logRef.id, undefined, { title, audience, targetId, messageId });
    return { success: true, notificationId: logRef.id, messageId, status: "accepted" };
  } catch (error) {
    await logRef.set({ status: "failed", error: error instanceof Error ? error.message : "FCM error" }, { merge: true });
    throw new HttpsError("internal", "FCM did not accept the notification. See the notification log for details.");
  }
});

export const registerZimmedarDevice = onCall(async (request) => {
  const actor = requireZimmedar(request);
  await requireActiveZimmedarAccount(actor);
  const token = cleanString(request.data?.token, "token", 20, 4096);
  const platform = cleanString(request.data?.platform ?? "web", "platform", 3, 20);
  const tokenId = createHash("sha256").update(token).digest("hex");
  await db.collection("user_devices").doc(tokenId).set({ uid: actor.uid, mosqueId: actor.mosqueId, token, platform, updatedAt: FieldValue.serverTimestamp() });
  return { success: true };
});

export const subscribeVisitorNotifications = onCall(async (request) => {
  const token = cleanString(request.data?.token, "token", 20, 4096);
  const mosqueId = optionalString(request.data?.mosqueId, 128);
  const locale = optionalString(request.data?.locale, 5) ?? "en";
  const platform = cleanString(request.data?.platform ?? "web", "platform", 3, 20);
  const topics = [CITY_TOPIC];
  if (mosqueId) {
    const mosque = await db.collection("mosques").doc(mosqueId).get();
    if (!mosque.exists || mosque.data()?.active !== true) throw new HttpsError("not-found", "Mosque not found.");
    topics.push(`mosque_${mosqueId}`);
  }
  for (const topic of topics) await messaging.subscribeToTopic([token], topic);
  const tokenId = createHash("sha256").update(token).digest("hex");
  await db.collection("visitor_tokens").doc(tokenId).set({ token, topics, locale, platform, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { success: true, topics };
});

export const recordVisitorEvent = onCall(async (request) => {
  const installationId = cleanString(request.data?.installationId, "installationId", 10, 128);
  const eventName = cleanString(request.data?.eventName, "eventName", 3, 50);
  if (!["page_view", "mosque_view", "favourite_selected"].includes(eventName)) throw new HttpsError("invalid-argument", "Unsupported visitor event.");
  const date = currentMoradabadDate();
  const installationHash = createHash("sha256").update(`${date}:${installationId}`).digest("hex");
  const aggregateRef = db.collection("visitor_analytics").doc(date);
  const installRef = db.collection("visitor_analytics").doc(date).collection("installations").doc(installationHash);
  await db.runTransaction(async (transaction) => {
    const install = await transaction.get(installRef);
    transaction.set(aggregateRef, {
      date,
      [`events.${eventName}`]: FieldValue.increment(1),
      totalEvents: FieldValue.increment(1),
      uniqueInstallations: FieldValue.increment(install.exists ? 0 : 1),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    if (!install.exists) transaction.set(installRef, { firstEvent: eventName, createdAt: FieldValue.serverTimestamp() });
  });
  return { success: true };
});

export const updateAdminSettings = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const settings = request.data?.settings;
  if (!settings || typeof settings !== "object") throw new HttpsError("invalid-argument", "Settings are required.");
  const thresholds = [settings.reminderDays, settings.warningDays, settings.inactiveDays];
  if (thresholds.some((value) => !Number.isInteger(value) || value < 1 || value > 90) || !(settings.reminderDays < settings.warningDays && settings.warningDays < settings.inactiveDays)) throw new HttpsError("invalid-argument", "Thresholds must be increasing values between 1 and 90 days.");
  const weights = settings.reliabilityWeights;
  if (!weights || typeof weights !== "object") throw new HttpsError("invalid-argument", "Reliability weights are required.");
  const total = Object.values(weights).reduce((sum: number, value) => sum + Number(value), 0);
  if (total !== 100) throw new HttpsError("invalid-argument", "Reliability weights must total 100.");
  const old = await db.collection("admin_settings").doc("global").get();
  await db.collection("admin_settings").doc("global").set({ ...settings, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid }, { merge: true });
  await audit(actor.uid, "admin_settings.updated", "admin_settings", "global", old.data(), settings);
  return { success: true };
});

export const updateAdSettings = onCall(async (request) => {
  const actor = requireSuperAdmin(request);
  const settings = {
    webEnabled: request.data?.adsWeb === true,
    testMode: request.data?.testAds !== false,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actor.uid,
  };
  await db.collection("admin_settings").doc("public").set({ ads: { webEnabled: settings.webEnabled, testMode: settings.testMode } }, { merge: true });
  await db.collection("admin_settings").doc("ads").set(settings, { merge: true });
  await audit(actor.uid, "advertisement_settings.updated", "admin_settings", "ads", undefined, settings);
  return { success: true };
});

export const onZimmedarRequestCreated = onDocumentCreated("zimmedar_requests/{requestId}", async (event) => {
  const data = event.data?.data();
  if (!data) return;
  await db.collection("sheets_sync_queue").add({ type: "verification_request", requestId: event.params.requestId, status: "pending", attempts: 0, createdAt: FieldValue.serverTimestamp() });
  await db.collection("notification_logs").add({ title: "New Zimmedar verification request", body: `${data.fullName} · ${data.mosqueName}`, audience: "super-admin", status: "queued", requestId: event.params.requestId, createdAt: FieldValue.serverTimestamp() });
});

export const monitorMosqueReliability = onSchedule({ schedule: "0 6 * * *", timeZone: "Asia/Kolkata" }, async () => {
  const settingsSnap = await db.collection("admin_settings").doc("global").get();
  const settings = settingsSnap.data() ?? {};
  const reminderDays = settings.reminderDays ?? 3;
  const warningDays = settings.warningDays ?? 7;
  const inactiveDays = settings.inactiveDays ?? 15;
  const mosques = await db.collection("mosques").where("active", "==", true).get();
  const batch = db.batch();
  const reminders: { uid: string; mosqueId: string; days: number }[] = [];
  for (const doc of mosques.docs) {
    const data = doc.data();
    const updated = data.lastPrayerUpdateAt?.toDate?.() ?? data.updatedAt?.toDate?.() ?? new Date(0);
    const days = Math.floor((Date.now() - updated.getTime()) / 86400000);
    const status = days >= inactiveDays ? "inactive" : days >= warningDays ? "attention" : days >= reminderDays ? "pending" : "updated";
    batch.set(doc.ref, { reliabilityStatus: status, daysSincePrayerUpdate: days, monitoringCheckedAt: FieldValue.serverTimestamp() }, { merge: true });
    if (days >= reminderDays) {
      batch.set(db.collection("notification_logs").doc(), { type: "zimmedar_update_reminder", mosqueId: doc.id, zimmedarId: data.zimmedarId ?? null, daysSinceUpdate: days, status: "queued", createdAt: FieldValue.serverTimestamp() });
      if (data.zimmedarId) reminders.push({ uid: data.zimmedarId, mosqueId: doc.id, days });
    }
  }
  await batch.commit();
  for (const reminder of reminders) {
    const delivery = await notifyZimmedarDevices(reminder.uid, "Prayer timetable update reminder", `Your mosque timetable has not been updated for ${reminder.days} days. Please review and publish the current Azaan and Jamaat times.`);
    await db.collection("notification_logs").add({ type: "zimmedar_update_reminder_delivery", mosqueId: reminder.mosqueId, zimmedarId: reminder.uid, status: delivery.status, successCount: delivery.successCount, failureCount: delivery.failureCount, createdAt: FieldValue.serverTimestamp() });
  }
  await audit("system", "reliability.monitoring_completed", "mosque", "all", undefined, { mosquesChecked: mosques.size });
});

export const annualReverification = onSchedule({ schedule: "0 7 * * 1", timeZone: "Asia/Kolkata" }, async () => {
  const due = await db.collection("users").where("role", "==", "zimmedar").where("nextVerificationAt", "<=", Timestamp.now()).get();
  for (const doc of due.docs) {
    await doc.ref.set({ status: "reverification-required", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await auth.setCustomUserClaims(doc.id, {});
    await auth.revokeRefreshTokens(doc.id);
    await db.collection("verification_history").add({ userId: doc.id, decision: "annual-reverification-required", actorId: "system", createdAt: FieldValue.serverTimestamp() });
  }
  return;
});

export { syncGoogleSheets, scheduledGoogleSheetsSync } from "./sheets";
