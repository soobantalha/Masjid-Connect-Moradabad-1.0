import { afterEach, describe, expect, it, vi } from "vitest";

const firebaseEnv = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "public-api-key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "example.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "example-project",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:abc",
} as const;

async function loadEnv() {
  vi.resetModules();
  return import("@/lib/env");
}

describe("browser-visible Firebase configuration", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads the required public values", async () => {
    Object.entries(firebaseEnv).forEach(([key, value]) => vi.stubEnv(key, value));
    const env = await loadEnv();
    expect(env.isFirebaseConfigured).toBe(true);
    expect(env.missingFirebaseConfig).toEqual([]);
    expect(env.publicFirebaseConfig.authDomain).toBe("example.firebaseapp.com");
  });

  it("fails closed when any required value is missing", async () => {
    Object.entries(firebaseEnv).forEach(([key, value]) => vi.stubEnv(key, value));
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "");
    const env = await loadEnv();
    expect(env.isFirebaseConfigured).toBe(false);
    expect(env.missingFirebaseConfig).toEqual(["NEXT_PUBLIC_FIREBASE_APP_ID"]);
  });
});
