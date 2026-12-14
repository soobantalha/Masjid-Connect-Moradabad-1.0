import "server-only";

import { getStorage } from "firebase-admin/storage";
import { getFirebaseAdminConfigStatus, getFirebaseAdminDb } from "./firebase-admin";
import { isFirebaseConfigured, missingFirebaseConfig, publicFirebaseConfig } from "./env";

type Bucket = ReturnType<ReturnType<typeof getStorage>["bucket"]>;

const FIRESTORE_COLLECTIONS = [
  "mosques",
  "zimmedar_requests",
  "users",
  "prayer_times",
  "global_events",
  "announcements",
  "admin_settings",
  "admin_trusted_devices",
  "admin_device_challenges",
  "audit_logs",
  "notification_logs",
] as const;

const TEMPORARY_PREFIX = /^(?:tmp|temp|cache|logs|exports|generated)(?:\/|$)/i;
const MAX_SCANNED_FILES = 1000;

export interface StorageFileSummary {
  path: string;
  bytes: number;
  updatedAt: string | null;
  contentType: string;
  temporary: boolean;
}

export interface FirebaseHealthReport {
  checkedAt: string;
  publicConfig: {
    configured: boolean;
    missing: string[];
    projectId: string | null;
    reachable: boolean | null;
    error: string | null;
  };
  admin: {
    configured: boolean;
    projectId: string | null;
    credentialSource: string;
    error: string | null;
    projectMismatch: boolean;
  };
  firestore: {
    connected: boolean;
    latencyMs: number | null;
    error: string | null;
    documentCounts: Record<string, number | null>;
    totalKnownDocuments: number;
  };
  storage: {
    configured: boolean;
    bucket: string | null;
    connected: boolean;
    error: string | null;
    scannedFiles: number;
    truncated: boolean;
    totalBytes: number;
    reclaimableBytes: number;
    prefixes: { prefix: string; files: number; bytes: number }[];
    files: StorageFileSummary[];
  };
}

function safeErrorMessage(error: unknown, fallback: string) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  if (/PERMISSION_DENIED|permission/i.test(raw)) {
    return "Permission denied. Grant this Firebase service account access to the required Firebase/Cloud resource.";
  }
  if (/NOT_FOUND|not found|404/i.test(raw)) return "The requested Firebase resource was not found in this project.";
  if (/UNAUTHENTICATED|invalid_grant|invalid credential|401/i.test(raw)) {
    return "Firebase rejected the server credential. Check the service-account key and project ID.";
  }
  if (/RESOURCE_EXHAUSTED|quota/i.test(raw)) return "Firebase quota is exhausted for this operation.";
  return raw.replace(/private_key[^\n]*/gi, "private_key [redacted]").slice(0, 300) || fallback;
}

async function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Firebase request timed out.")), milliseconds);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function bucketCandidates(projectId: string | null) {
  return [...new Set([
    process.env.FIREBASE_STORAGE_BUCKET?.trim(),
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
    projectId ? `${projectId}.firebasestorage.app` : "",
    projectId ? `${projectId}.appspot.com` : "",
  ].filter((value): value is string => Boolean(value)))];
}

async function resolveStorageBucket(projectId: string | null): Promise<{ bucket: Bucket | null; name: string | null; error: string | null }> {
  const storage = getStorage();
  const candidates = bucketCandidates(projectId);
  if (!candidates.length) return { bucket: null, name: null, error: "No Firebase Storage bucket name is configured." };
  let lastError = "";
  for (const name of candidates) {
    try {
      const bucket = storage.bucket(name);
      const [exists] = await withTimeout(bucket.exists(), 4_000);
      if (exists) return { bucket, name, error: null };
    } catch (error) {
      lastError = safeErrorMessage(error, "Storage bucket could not be reached.");
    }
  }
  return {
    bucket: null,
    name: candidates[0] ?? null,
    error: lastError || "No Storage bucket was found. Set FIREBASE_STORAGE_BUCKET to the exact bucket name from Firebase Console → Storage.",
  };
}

function fileSummary(file: { name: string; metadata: Record<string, unknown> }): StorageFileSummary {
  const bytes = Number(file.metadata.size ?? 0) || 0;
  const updated = typeof file.metadata.updated === "string"
    ? file.metadata.updated
    : typeof file.metadata.timeCreated === "string"
      ? file.metadata.timeCreated
      : null;
  return {
    path: file.name,
    bytes,
    updatedAt: updated,
    contentType: typeof file.metadata.contentType === "string" ? file.metadata.contentType : "application/octet-stream",
    temporary: TEMPORARY_PREFIX.test(file.name),
  };
}

async function storageReport(projectId: string | null): Promise<FirebaseHealthReport["storage"]> {
  const base: FirebaseHealthReport["storage"] = {
    configured: false,
    bucket: null,
    connected: false,
    error: null,
    scannedFiles: 0,
    truncated: false,
    totalBytes: 0,
    reclaimableBytes: 0,
    prefixes: [],
    files: [],
  };
  try {
    const { bucket, name, error } = await resolveStorageBucket(projectId);
    base.bucket = name;
    if (!bucket) {
      base.error = error;
      return base;
    }
    base.configured = true;
    const [files, nextQuery] = await withTimeout(
      bucket.getFiles({ autoPaginate: false, maxResults: MAX_SCANNED_FILES }),
      15_000,
    );
    base.connected = true;
    base.scannedFiles = files.length;
    base.truncated = Boolean(nextQuery);
    const summaries = files.map((file) => fileSummary(file as unknown as { name: string; metadata: Record<string, unknown> }));
    base.totalBytes = summaries.reduce((sum, file) => sum + file.bytes, 0);
    const now = Date.now();
    const cleanup = summaries.filter((file) => file.temporary && (
      !file.updatedAt || now - new Date(file.updatedAt).getTime() > 30 * 24 * 60 * 60 * 1000
    ));
    base.reclaimableBytes = cleanup.reduce((sum, file) => sum + file.bytes, 0);
    const prefixMap = new Map<string, { prefix: string; files: number; bytes: number }>();
    for (const file of summaries) {
      const prefix = file.path.includes("/") ? `${file.path.split("/")[0]}/` : "(root)";
      const row = prefixMap.get(prefix) ?? { prefix, files: 0, bytes: 0 };
      row.files += 1;
      row.bytes += file.bytes;
      prefixMap.set(prefix, row);
    }
    base.prefixes = [...prefixMap.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 12);
    const largest = [...summaries].sort((a, b) => b.bytes - a.bytes).slice(0, 30);
    const cleanupPaths = new Set(cleanup.map((file) => file.path));
    base.files = [
      ...largest,
      ...cleanup.filter((file) => !largest.some((item) => item.path === file.path)).slice(0, 30),
    ].map((file) => ({ ...file, temporary: cleanupPaths.has(file.path) }));
    return base;
  } catch (error) {
    base.error = safeErrorMessage(error, "Firebase Storage could not be scanned.");
    return base;
  }
}

async function checkPublicFirestore(): Promise<{ reachable: boolean | null; error: string | null }> {
  if (!isFirebaseConfigured) return { reachable: null, error: null };
  try {
    const response = await withTimeout(fetch(
      `https://firestore.googleapis.com/v1/projects/${publicFirebaseConfig.projectId}/databases/(default)/documents:runQuery?key=${publicFirebaseConfig.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "mosques" }],
            where: {
              compositeFilter: {
                op: "AND",
                filters: [
                  { fieldFilter: { field: { fieldPath: "active" }, op: "EQUAL", value: { booleanValue: true } } },
                  { fieldFilter: { field: { fieldPath: "verified" }, op: "EQUAL", value: { booleanValue: true } } },
                ],
              },
            },
            limit: 1,
          },
        }),
        cache: "no-store",
      },
    ), 8_000);
    if (!response.ok) {
      return {
        reachable: false,
        error: response.status === 403
          ? "Public Firestore query was rejected. Deploy the supplied Firestore rules and confirm the web API key."
          : `Public Firestore query failed with HTTP ${response.status}.`,
      };
    }
    return { reachable: true, error: null };
  } catch (error) {
    return { reachable: false, error: safeErrorMessage(error, "Public Firestore could not be reached.") };
  }
}

export async function getFirebaseHealthReport(): Promise<FirebaseHealthReport> {
  const adminStatus = getFirebaseAdminConfigStatus();
  const projectId = adminStatus.projectId ?? publicFirebaseConfig.projectId ?? null;
  const publicConnection = await checkPublicFirestore();
  const projectMismatch = Boolean(
    adminStatus.projectId && publicFirebaseConfig.projectId && adminStatus.projectId !== publicFirebaseConfig.projectId,
  );
  const report: FirebaseHealthReport = {
    checkedAt: new Date().toISOString(),
    publicConfig: {
      configured: isFirebaseConfigured,
      missing: [...missingFirebaseConfig],
      projectId: publicFirebaseConfig.projectId ?? null,
      reachable: publicConnection.reachable,
      error: publicConnection.error,
    },
    admin: {
      configured: adminStatus.configured,
      projectId: adminStatus.projectId,
      credentialSource: adminStatus.credentialSource,
      error: projectMismatch
        ? `Public Firebase project (${publicFirebaseConfig.projectId}) and Admin project (${adminStatus.projectId}) do not match.`
        : adminStatus.error,
      projectMismatch,
    },
    firestore: {
      connected: false,
      latencyMs: null,
      error: null,
      documentCounts: {},
      totalKnownDocuments: 0,
    },
    storage: await storageReport(projectId),
  };

  const db = getFirebaseAdminDb();
  if (!db) {
    report.firestore.error = adminStatus.error ?? "Firebase Admin is not configured, so the server cannot read Firestore.";
    return report;
  }
  try {
    const started = Date.now();
    await withTimeout(db.collection("admin_settings").doc("global").get(), 8_000);
    report.firestore.connected = true;
    report.firestore.latencyMs = Date.now() - started;
    const counts = await Promise.all(FIRESTORE_COLLECTIONS.map(async (name) => {
      try {
        const snapshot = await withTimeout(db.collection(name).count().get(), 8_000);
        return [name, snapshot.data().count] as const;
      } catch {
        return [name, null] as const;
      }
    }));
    report.firestore.documentCounts = Object.fromEntries(counts);
    report.firestore.totalKnownDocuments = counts.reduce((sum, [, count]) => sum + (count ?? 0), 0);
  } catch (error) {
    report.firestore.error = safeErrorMessage(error, "Firestore could not be reached.");
  }
  return report;
}

export async function deleteFirebaseStorageFile(path: string) {
  if (!path || path.length > 1024 || path.startsWith("/") || /[\u0000-\u001f]/.test(path)) {
    throw new Error("A valid Storage object path is required.");
  }
  const admin = getFirebaseAdminConfigStatus();
  const projectId = admin.projectId ?? publicFirebaseConfig.projectId ?? null;
  const { bucket, name, error } = await resolveStorageBucket(projectId);
  if (!bucket) throw new Error(error ?? "Firebase Storage is not configured.");
  const file = bucket.file(path);
  const [exists] = await withTimeout(file.exists(), 10_000);
  if (!exists) throw new Error("This Storage file no longer exists.");
  const [metadata] = await withTimeout(file.getMetadata(), 10_000);
  const bytes = Number(metadata.size ?? 0) || 0;
  await withTimeout(file.delete(), 15_000);
  return { bucket: name, path, bytes };
}
