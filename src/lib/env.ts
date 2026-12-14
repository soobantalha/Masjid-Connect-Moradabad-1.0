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
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: optionalString,
  NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: optionalString,
  NEXT_PUBLIC_FIREBASE_VAPID_KEY: optionalString,
  NEXT_PUBLIC_SITE_URL: z.string().url().optional().catch(undefined),
});

// Next.js only inlines direct NEXT_PUBLIC_* property accesses into browser
// bundles. Passing the whole `process.env` object makes the client see an
// empty object, which caused a server/client Firebase configuration mismatch.
const parsed = publicEnvSchema.safeParse({
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  NEXT_PUBLIC_FIREBASE_VAPID_KEY: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});
const env = parsed.success ? parsed.data : {};

export const publicFirebaseConfig = {
  apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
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

// Canonical URLs must never point search engines at a deployment-local host in
// production. Prefer the explicitly configured domain, then Vercel's stable
// production/deployment host, and only use localhost during local development.
const vercelProductionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
const vercelDeploymentUrl = process.env.VERCEL_URL?.trim();
const configuredSiteUrl = env.NEXT_PUBLIC_SITE_URL;
const configuredIsLocal = Boolean(
  configuredSiteUrl && /^(localhost|127\.0\.0\.1)(?::\d+)?$/i.test(new URL(configuredSiteUrl).host),
);
// A copied .env.example must not make a production sitemap point at localhost.
const usableConfiguredUrl = configuredSiteUrl && !(process.env.NODE_ENV === "production" && configuredIsLocal)
  ? configuredSiteUrl
  : undefined;
const productionFallback = "https://masjidconnectmbd.vercel.app";
export const siteUrl = new URL(
  usableConfiguredUrl ??
    (vercelProductionUrl
      ? `https://${vercelProductionUrl.replace(/^https?:\/\//, "")}`
      : vercelDeploymentUrl
        ? `https://${vercelDeploymentUrl.replace(/^https?:\/\//, "")}`
        : process.env.NODE_ENV === "production"
          ? productionFallback
          : "http://localhost:3000"),
);

export const vapidKey = env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
