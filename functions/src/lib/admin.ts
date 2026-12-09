import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";

if (!getApps().length) initializeApp();

export const db = getFirestore();
export const auth = getAuth();
export const messaging = getMessaging();
export { FieldValue, Timestamp };

export interface Actor { uid: string; role: string; mosqueId?: string }

export function requireSuperAdmin(request: CallableRequest): Actor {
  if (!request.auth || request.auth.token.email_verified !== true || request.auth.token.role !== "superAdmin") {
    throw new HttpsError("permission-denied", "Verified Super Admin access is required.");
  }
  return { uid: request.auth.uid, role: "superAdmin" };
}

export async function requireActiveZimmedarAccount(actor: Actor) {
  if (actor.role !== "zimmedar" || !actor.mosqueId) throw new HttpsError("permission-denied", "Zimmedar access is required.");
  const user = await db.collection("users").doc(actor.uid).get();
  if (!user.exists || user.data()?.status !== "active" || user.data()?.emailVerified !== true || user.data()?.mosqueId !== actor.mosqueId) {
    throw new HttpsError("permission-denied", "This Zimmedar account is not active. Contact the Super Admin.");
  }
}
export function requireZimmedar(request: CallableRequest): Actor {
  const mosqueId = request.auth?.token.mosqueId;
  if (!request.auth || request.auth.token.email_verified !== true || request.auth.token.role !== "zimmedar" || typeof mosqueId !== "string") {
    throw new HttpsError("permission-denied", "An active, verified Zimmedar account is required.");
  }
  return { uid: request.auth.uid, role: "zimmedar", mosqueId };
}

export async function audit(actorId: string, action: string, targetType: string, targetId: string, oldValues?: unknown, newValues?: unknown) {
  await db.collection("audit_logs").add({
    actorId,
    action,
    targetType,
    targetId,
    oldValues: oldValues ?? null,
    newValues: newValues ?? null,
    createdAt: FieldValue.serverTimestamp(),
  });
}

export function cleanString(value: unknown, field: string, min = 1, max = 500) {
  if (typeof value !== "string") throw new HttpsError("invalid-argument", `${field} is required.`);
  const clean = value.trim();
  if (clean.length < min || clean.length > max) throw new HttpsError("invalid-argument", `${field} must be between ${min} and ${max} characters.`);
  return clean;
}

export function optionalString(value: unknown, max = 500) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > max) throw new HttpsError("invalid-argument", "Invalid optional text value.");
  return value.trim();
}

export function isoDate(value: unknown) {
  const text = cleanString(value, "date", 10, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(`${text}T12:00:00Z`))) throw new HttpsError("invalid-argument", "Invalid ISO date.");
  return text;
}

export function clock(value: unknown, field: string, optional = false) {
  if (optional && (value == null || value === "")) return null;
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new HttpsError("invalid-argument", `${field} must use 24-hour HH:mm format.`);
  return value;
}

export function validateTimings(input: unknown) {
  if (!input || typeof input !== "object") throw new HttpsError("invalid-argument", "Prayer timings are required.");
  const source = input as Record<string, { azaan?: unknown; jamaat?: unknown }>;
  const names = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as const;
  const result: Record<string, { azaan: string; jamaat?: string }> = {};
  for (const name of names) {
    const row = source[name];
    if (!row || typeof row !== "object") throw new HttpsError("invalid-argument", `${name} timing is required.`);
    result[name] = { azaan: clock(row.azaan, `${name} Azaan`) as string };
    if (name !== "sunrise") {
      const jamaat = clock(row.jamaat, `${name} Jamaat`, true);
      if (jamaat) result[name].jamaat = jamaat;
    }
  }
  return result;
}

export async function sendTopicNotification(input: { title: string; body: string; topic: string; url?: string; priority?: string; tag?: string }) {
  return messaging.send({
    topic: input.topic,
    notification: { title: input.title, body: input.body },
    data: { url: input.url ?? "/", priority: input.priority ?? "normal", tag: input.tag ?? "" },
    webpush: {
      fcmOptions: { link: input.url ?? "/" },
      notification: {
        icon: "/brand/mcm-icon-192.png",
        badge: "/brand/mcm-icon-192.png",
        tag: input.tag ?? "mcm-notification",
      },
    },
  });
}


export async function notifyZimmedarDevices(uid: string, title: string, body: string, url = "/zimmedar/dashboard") {
  const devices = await db.collection("user_devices").where("uid", "==", uid).limit(20).get();
  const tokens = devices.docs.map((doc) => doc.data().token).filter((token): token is string => typeof token === "string");
  if (!tokens.length) return { status: "no-registered-device", successCount: 0, failureCount: 0 };
  const response = await messaging.sendEachForMulticast({ tokens, notification: { title, body }, data: { url } });
  const invalid: string[] = [];
  response.responses.forEach((result, index) => {
    if (!result.success && ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(result.error?.code ?? "")) invalid.push(tokens[index]);
  });
  if (invalid.length) {
    const batch = db.batch();
    devices.docs.filter((doc) => invalid.includes(doc.data().token)).forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
  return { status: response.successCount > 0 ? "accepted" : "failed", successCount: response.successCount, failureCount: response.failureCount };
}

export function currentMoradabadDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}
