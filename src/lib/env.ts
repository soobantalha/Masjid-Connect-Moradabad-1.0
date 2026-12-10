import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

const publicEnvSchema = z.object({
  NEXT_PUBLIC_FIREBASE_API_KEY: optionalString,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: optionalString,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: optionalString,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: optionalString,
  NEXT_PUBLIC_FIREBASE_APP_ID: optionalString,
  NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: optionalString,
  NEXT_PUBLIC_FIREBASE_VAPID_KEY: optionalString,
  NEXT_PUBLIC_SITE_URL: z.string().url().optional().catch(undefined),
});

const parsed = publicEnvSchema.safeParse(process.env);
const env = parsed.success ? parsed.data : {};

export const publicFirebaseConfig = {
  apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
} as const;

export const isFirebaseConfigured = Boolean(
  publicFirebaseConfig.apiKey &&
    publicFirebaseConfig.authDomain &&
    publicFirebaseConfig.projectId &&
    publicFirebaseConfig.appId,
);

export const requiredFirebaseConfig = {
  NEXT_PUBLIC_FIREBASE_API_KEY: publicFirebaseConfig.apiKey,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: publicFirebaseConfig.authDomain,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: publicFirebaseConfig.projectId,
  NEXT_PUBLIC_FIREBASE_APP_ID: publicFirebaseConfig.appId,
} as const;

export const missingFirebaseConfig = Object.entries(requiredFirebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

export const siteUrl = new URL(
  env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000"),
);

export const vapidKey = env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
