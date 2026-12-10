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
