import "server-only";

import { applicationDefault, cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { z } from "zod";

export const ADMIN_SESSION_COOKIE = "mcm_admin_session";
export const ADMIN_SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
export const ZIMMEDAR_SESSION_COOKIE = "mcm_zimmedar_session";
export const ZIMMEDAR_SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

const serviceAccountSchema = z.object({
  project_id: z.string().min(1),
  client_email: z.string().email(),
  private_key: z.string().min(1),
}).passthrough();

export type FirebaseCredentialSource =
  | "firebase_service_account_json"
  | "google_service_account_json"
  | "service_account_environment"
  | "application_default"
  | "none";

interface ResolvedAdminCredentials {
  projectId: string | null;
  credentialSource: FirebaseCredentialSource;
  serviceAccount?: { projectId: string; clientEmail: string; privateKey: string };
  applicationDefault?: boolean;
}

let cachedApp: App | null | undefined;
let cachedAuth: Auth | null | undefined;
let cachedDb: Firestore | null | undefined;
let cachedResolution: ResolvedAdminCredentials | null | undefined;
let configurationError: string | null = null;

function parseServiceAccount(value: string, source: FirebaseCredentialSource): ResolvedAdminCredentials {
  const parsed = serviceAccountSchema.parse(JSON.parse(value));
  return {
    projectId: parsed.project_id,
    credentialSource: source,
    serviceAccount: {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, "\n"),
    },
  };
}

/**
 * Supports the original single JSON credential, individual service-account
 * fields, base64 JSON, and Google Application Default Credentials. This keeps
 * production setup flexible without ever exposing credential values.
 */
function resolveAdminCredentials(): ResolvedAdminCredentials | null {
  if (cachedResolution !== undefined) return cachedResolution;
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    null;

  const firebaseJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const googleJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const base64Json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  try {
    if (firebaseJson) {
      cachedResolution = parseServiceAccount(firebaseJson, "firebase_service_account_json");
    } else if (base64Json) {
      cachedResolution = parseServiceAccount(
        Buffer.from(base64Json, "base64").toString("utf8"),
        "firebase_service_account_json",
      );
    } else if (googleJson) {
      cachedResolution = parseServiceAccount(googleJson, "google_service_account_json");
    } else if (clientEmail && privateKey) {
      if (!envProjectId) {
        configurationError = "FIREBASE_PROJECT_ID is required when using FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.";
        cachedResolution = null;
        return cachedResolution;
      }
      cachedResolution = {
        projectId: envProjectId,
        credentialSource: "service_account_environment",
        serviceAccount: {
          projectId: envProjectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, "\n"),
        },
      };
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE) {
      if (!envProjectId) {
        configurationError = "FIREBASE_PROJECT_ID is required for Application Default Credentials.";
        cachedResolution = null;
        return cachedResolution;
      }
      cachedResolution = {
        projectId: envProjectId,
        credentialSource: "application_default",
        applicationDefault: true,
      };
    } else {
      configurationError = "Firebase Admin credentials are missing. Add FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.";
      cachedResolution = null;
      return cachedResolution;
    }
    // FIREBASE_PROJECT_ID selects the target project. It normally equals the
    // credential's project_id, but a cross-project service account can be valid
    // when it has been granted IAM access to the target Firebase project.
    if (envProjectId && cachedResolution.projectId !== envProjectId) {
      cachedResolution = {
        ...cachedResolution,
        projectId: envProjectId,
        serviceAccount: cachedResolution.serviceAccount
          ? { ...cachedResolution.serviceAccount, projectId: envProjectId }
          : undefined,
      };
    }
    if (!cachedResolution.projectId) cachedResolution.projectId = envProjectId;
    if (!cachedResolution.projectId) {
      configurationError = "Firebase project ID is missing.";
      cachedResolution = null;
    }
  } catch {
    configurationError = "Firebase service-account credentials could not be parsed. Check the JSON/private-key format.";
    cachedResolution = null;
  }
  return cachedResolution;
}

/** Server-only Firebase Admin access for Next.js route handlers/components. */
function getFirebaseAdminApp(): App | null {
  if (cachedApp !== undefined) return cachedApp;
  const resolution = resolveAdminCredentials();
  if (!resolution?.projectId) {
    cachedApp = null;
    return cachedApp;
  }
  try {
    cachedApp = getApps().length
      ? getApp()
      : initializeApp({
          credential: resolution.serviceAccount
            ? cert(resolution.serviceAccount)
            : applicationDefault(),
          projectId: resolution.projectId,
          storageBucket: process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || undefined,
        });
  } catch {
    configurationError = "Firebase Admin initialization failed. Check the service-account credential and project ID.";
    console.error("Firebase Admin initialization failed. Check the server credential format.");
    cachedApp = null;
  }
  return cachedApp;
}

export function getFirebaseAdminAuth(): Auth | null {
  if (cachedAuth !== undefined) return cachedAuth;
  const app = getFirebaseAdminApp();
  cachedAuth = app ? getAuth(app) : null;
  return cachedAuth;
}

export function getFirebaseAdminDb(): Firestore | null {
  if (cachedDb !== undefined) return cachedDb;
  const app = getFirebaseAdminApp();
  cachedDb = app ? getFirestore(app) : null;
  return cachedDb;
}

export function isFirebaseAdminConfigured() {
  return Boolean(getFirebaseAdminAuth());
}

export function getFirebaseAdminConfigStatus() {
  const app = getFirebaseAdminApp();
  const resolution = resolveAdminCredentials();
  return {
    configured: Boolean(app),
    projectId: resolution?.projectId ?? null,
    credentialSource: resolution?.credentialSource ?? "none" as FirebaseCredentialSource,
    error: app ? null : configurationError,
  };
}
