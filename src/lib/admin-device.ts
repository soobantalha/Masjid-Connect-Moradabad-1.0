import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

export const ADMIN_DEVICE_COLLECTION = "admin_trusted_devices";
export const ADMIN_DEVICE_CHALLENGE_COLLECTION = "admin_device_challenges";
export const ADMIN_DEVICE_CHALLENGE_TTL_MS = 30 * 60 * 1000;

type Db = FirebaseFirestore.Firestore;

export function hashAdminDeviceId(deviceId: string) {
  return createHash("sha256").update(deviceId).digest("hex");
}

function deviceDocId(uid: string, deviceId: string) {
  return `${uid}_${hashAdminDeviceId(deviceId)}`;
}

export async function checkAdminDevice(
  db: Db,
  input: { uid: string; email: string; deviceId: string },
): Promise<
  | { trusted: true }
  | { trusted: false; verificationId: string; email: string }
> {
  const ref = db.collection(ADMIN_DEVICE_COLLECTION).doc(deviceDocId(input.uid, input.deviceId));
  const snap = await ref.get();
  if (snap.exists && snap.data()?.status === "trusted" && snap.data()?.uid === input.uid) {
    await ref.set({
      lastSeenAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { trusted: true };
  }

  const verificationId = randomBytes(24).toString("hex");
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + ADMIN_DEVICE_CHALLENGE_TTL_MS));
  const batch = db.batch();
  batch.set(ref, {
    uid: input.uid,
    email: input.email,
    deviceHash: hashAdminDeviceId(input.deviceId),
    status: "pending",
    createdAt: snap.exists ? snap.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  batch.set(db.collection(ADMIN_DEVICE_CHALLENGE_COLLECTION).doc(verificationId), {
    kind: "device",
    uid: input.uid,
    email: input.email,
    deviceId: input.deviceId,
    deviceDocId: deviceDocId(input.uid, input.deviceId),
    status: "pending",
    expiresAt,
    createdAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return { trusted: false, verificationId, email: input.email };
}

export async function trustAdminDeviceFromChallenge(
  db: Db,
  input: { uid: string; email: string; emailVerified: boolean; challenge: string; deviceId: string },
): Promise<{ deviceId: string } | null> {
  if (!input.emailVerified) return null;
  const challengeRef = db.collection(ADMIN_DEVICE_CHALLENGE_COLLECTION).doc(input.challenge);
  const snap = await challengeRef.get();
  if (!snap.exists) return null;
  const data = snap.data()!;
  const expiresAt = data.expiresAt?.toDate?.()?.getTime?.() ?? 0;
  if (data.uid !== input.uid || data.status !== "pending" || expiresAt <= Date.now()) return null;
  if (typeof data.email !== "string" || data.email.trim().toLowerCase() !== input.email.trim().toLowerCase()) {
    return null;
  }

  if (data.kind === "login") {
    // The caller has just completed Firebase's single-use email-link sign-in.
    // That is fresh proof of mailbox control, unlike an old emailVerified flag.
    // The original browser/device completes the password factor afterwards.
    await challengeRef.set({
      status: "verified",
      verifiedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { deviceId: input.deviceId };
  }

  // Legacy trusted-device challenge: it must return to the same browser.
  if (typeof data.deviceId !== "string" || typeof data.deviceDocId !== "string") return null;
  if (data.deviceId !== input.deviceId) return null;
  const batch = db.batch();
  batch.set(challengeRef, {
    status: "verified",
    verifiedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  batch.set(db.collection(ADMIN_DEVICE_COLLECTION).doc(data.deviceDocId), {
    uid: input.uid,
    email: input.email,
    deviceHash: hashAdminDeviceId(data.deviceId),
    status: "trusted",
    trustedAt: FieldValue.serverTimestamp(),
    lastSeenAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await batch.commit();
  return { deviceId: data.deviceId };
}

/**
 * Creates a fresh email-verification challenge for every Super Admin session.
 * A trusted device alone never grants a session: the owner must prove control
 * of the administrator mailbox each time.
 */
export async function createAdminLoginChallenge(
  db: Db,
  input: { uid: string; email: string; deviceId: string },
): Promise<{ verificationId: string; email: string }> {
  const verificationId = randomBytes(24).toString("hex");
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + ADMIN_DEVICE_CHALLENGE_TTL_MS));
  await db.collection(ADMIN_DEVICE_CHALLENGE_COLLECTION).doc(verificationId).set({
    kind: "login",
    uid: input.uid,
    email: input.email,
    deviceId: input.deviceId,
    deviceDocId: deviceDocId(input.uid, input.deviceId),
    status: "pending",
    expiresAt,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { verificationId, email: input.email };
}

/**
 * Returns a still-usable login challenge previously issued to this exact
 * administrator/device. Reusing it avoids sending a new Firebase email every
 * time the administrator retries the password or reloads the sign-in page.
 */
export async function reusableAdminLoginChallenge(
  db: Db,
  input: { uid: string; email: string; deviceId: string; challenge: string },
): Promise<{ verificationId: string; email: string; status: "pending" | "verified" } | null> {
  if (!/^[a-f0-9]{48}$/.test(input.challenge)) return null;
  const ref = db.collection(ADMIN_DEVICE_CHALLENGE_COLLECTION).doc(input.challenge);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const data = snap.data()!;
  const expiresAt = data.expiresAt?.toDate?.()?.getTime?.() ?? 0;
  if (data.kind !== "login" || expiresAt <= Date.now()) return null;
  if (data.uid !== input.uid || data.deviceId !== input.deviceId) return null;
  if (typeof data.email !== "string" || data.email.trim().toLowerCase() !== input.email.trim().toLowerCase()) return null;
  if (data.status !== "pending" && data.status !== "verified") return null;
  return { verificationId: input.challenge, email: data.email, status: data.status };
}

/**
 * Validates and consumes the email challenge after the second password check.
 * Challenges are single-use and short-lived, so a copied link cannot be reused.
 */
export async function consumeAdminLoginChallenge(
  db: Db,
  input: { uid: string; email: string; deviceId: string; challenge: string },
): Promise<boolean> {
  const challengeRef = db.collection(ADMIN_DEVICE_CHALLENGE_COLLECTION).doc(input.challenge);
  const snap = await challengeRef.get();
  if (!snap.exists) return false;
  const data = snap.data()!;
  const expiresAt = data.expiresAt?.toDate?.()?.getTime?.() ?? 0;
  if (data.kind !== "login" || data.status !== "verified" || expiresAt <= Date.now()) return false;
  if (data.uid !== input.uid) return false;
  if (typeof data.email !== "string" || data.email.trim().toLowerCase() !== input.email.trim().toLowerCase()) return false;
  // The mailbox link may be opened on a different device from the original
  // sign-in tab. The single-use challenge is bound to the verified account and
  // email; the password factor is checked separately before this consumption.
  await challengeRef.set({
    status: "consumed",
    consumedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return true;
}
