import { applicationDefault, cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export const ADMIN_SESSION_COOKIE = "mcm_admin_session";
export const ADMIN_SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
export const ZIMMEDAR_SESSION_COOKIE = "mcm_zimmedar_session";
export const ZIMMEDAR_SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

let cachedApp: App | null | undefined;
let cachedAuth: Auth | null | undefined;
let cachedDb: Firestore | null | undefined;

function serviceAccountFrom(value: string) {
  const parsed = JSON.parse(value);
  if (parsed.private_key) parsed.private_key = String(parsed.private_key).replace(/\\n/g, "\n");
  return parsed;
}

/**
 * Server-only Firebase Admin access for Next.js route handlers and server layouts.
 * Vercel uses FIREBASE_SERVICE_ACCOUNT_JSON (or GOOGLE_SERVICE_ACCOUNT_JSON).
 * Local development may instead use GOOGLE_APPLICATION_CREDENTIALS.
 */
function getFirebaseAdminApp(): App | null {
  if (cachedApp !== undefined) return cachedApp;
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const hasApplicationCredentials = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE);
  if (!projectId || (!serviceAccountJson && !hasApplicationCredentials)) {
    cachedApp = null;
    return cachedApp;
  }
  try {
    cachedApp = getApps().length
      ? getApp()
      : initializeApp({
          credential: serviceAccountJson ? cert(serviceAccountFrom(serviceAccountJson)) : applicationDefault(),
          projectId,
        });
  } catch (error) {
    console.error("Firebase Admin initialization failed", error);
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
