// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getFirebaseAdminConfigStatus: vi.fn(),
  getFirebaseAdminDb: vi.fn(),
  bucket: vi.fn(),
}));

vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdminConfigStatus: mocks.getFirebaseAdminConfigStatus,
  getFirebaseAdminDb: mocks.getFirebaseAdminDb,
}));

vi.mock("@/lib/env", () => ({
  isFirebaseConfigured: true,
  missingFirebaseConfig: [],
  publicFirebaseConfig: { projectId: "test-project", apiKey: "test-key" },
}));

vi.mock("firebase-admin/storage", () => ({
  getStorage: () => ({ bucket: mocks.bucket }),
}));

import { deleteFirebaseStorageFile, getFirebaseHealthReport } from "@/lib/firebase-health";

const oldFile = {
  name: "tmp/old-export.zip",
  metadata: {
    size: "2048",
    updated: "2025-01-01T00:00:00.000Z",
    contentType: "application/zip",
  },
};
const logoFile = {
  name: "assets/logo.png",
  metadata: {
    size: "1024",
    updated: "2026-12-01T00:00:00.000Z",
    contentType: "image/png",
  },
};
const deleteFile = vi.fn();
const getMetadata = vi.fn();
const exists = vi.fn();

function storageBucket() {
  return {
    exists: vi.fn(async () => [true]),
    getFiles: vi.fn(async () => [[oldFile, logoFile], null]),
    file: vi.fn(() => ({
      exists,
      getMetadata,
      delete: deleteFile,
    })),
  };
}

describe("Firebase health and storage report", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFirebaseAdminConfigStatus.mockReturnValue({
      configured: true,
      projectId: "test-project",
      credentialSource: "firebase_service_account_json",
      error: null,
    });
    const count = vi.fn(async () => ({ data: () => ({ count: 3 }) }));
    mocks.getFirebaseAdminDb.mockReturnValue({
      collection: () => ({
        doc: () => ({ get: vi.fn(async () => ({ exists: false })) }),
        count: () => ({ get: count }),
      }),
    });
    mocks.bucket.mockImplementation(() => storageBucket());
    exists.mockResolvedValue([true]);
    getMetadata.mockResolvedValue([{ size: "2048" }]);
    deleteFile.mockResolvedValue(undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("reports connectivity, document counts and storage usage", async () => {
    const report = await getFirebaseHealthReport();
    expect(report.publicConfig).toMatchObject({ configured: true, reachable: true, projectId: "test-project" });
    expect(report.firestore.connected).toBe(true);
    expect(report.firestore.totalKnownDocuments).toBeGreaterThan(0);
    expect(report.storage).toMatchObject({
      connected: true,
      scannedFiles: 2,
      totalBytes: 3072,
      reclaimableBytes: 2048,
    });
    expect(report.storage.files.find((file) => file.path === "tmp/old-export.zip")?.temporary).toBe(true);
  });

  it("detects a public/Admin project mismatch", async () => {
    mocks.getFirebaseAdminConfigStatus.mockReturnValue({
      configured: true,
      projectId: "other-project",
      credentialSource: "firebase_service_account_json",
      error: null,
    });
    const report = await getFirebaseHealthReport();
    expect(report.admin.projectMismatch).toBe(true);
    expect(report.admin.error).toContain("do not match");
  });

  it("deletes only an existing exact Storage object", async () => {
    const result = await deleteFirebaseStorageFile("tmp/old-export.zip");
    expect(result).toMatchObject({ path: "tmp/old-export.zip", bytes: 2048, bucket: "test-project.firebasestorage.app" });
    expect(deleteFile).toHaveBeenCalledOnce();
  });
});
