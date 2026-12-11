// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const docs = (rows: Record<string, unknown>[]) => rows.map((row, index) => ({
  id: String(row.id ?? `doc-${index}`),
  data: () => row,
}));

const mocks = vi.hoisted(() => {
  const collections: Record<string, Record<string, unknown>[]> = { mosques: [], announcements: [] };
  const db = {
    collection: vi.fn((name: string) => {
      let rows = collections[name] ?? [];
      const query = {
        where: (field: string, _op: string, value: unknown) => {
          rows = rows.filter((row) => row[field] === value);
          return query;
        },
        limit: () => ({
          get: async () => ({ docs: docs(rows) }),
        }),
      };
      return query;
    }),
  };
  return { collections, db };
});

vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdminDb: () => mocks.db,
}));
vi.mock("@/lib/env", () => ({
  isFirebaseConfigured: false,
  publicFirebaseConfig: { projectId: "example", apiKey: "public-key" },
}));
const sheets = vi.hoisted(() => ({
  readAnnouncementsFromSheets: vi.fn(async (): Promise<Record<string, unknown>[]> => []),
  readMosqueEventsFromSheets: vi.fn(async () => []),
}));
vi.mock("@/lib/google-sheets", () => sheets);

import { clearPublicDataCaches, getAnnouncements, getCityAnnouncements, getMosques } from "@/lib/server-data";

describe("public server data reads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPublicDataCaches();
    mocks.collections.mosques = [
      { id: "m1", name: "Verified Masjid", address: "Address 1", locality: "Locality", city: "Moradabad", state: "Uttar Pradesh", phone: "+91 98765 43210", zimmedarId: "private-manager-uid", verified: true, active: true },
      { id: "m2", name: "Inactive Masjid", address: "Address 2", locality: "Locality", city: "Moradabad", state: "Uttar Pradesh", verified: true, active: false },
    ];
    mocks.collections.announcements = [
      { id: "a1", mosqueId: "m1", title: "Published", body: "Visible announcement", priority: "normal", status: "published", publishedAt: "2026-12-10T10:00:00.000Z" },
      { id: "a2", mosqueId: "m1", title: "Draft", body: "Hidden draft", priority: "normal", status: "draft", publishedAt: "2026-12-10T10:00:00.000Z" },
      { id: "a3", mosqueId: "m1", title: "Expired", body: "Expired announcement", priority: "normal", status: "published", publishedAt: "2026-12-01T10:00:00.000Z", expiresAt: "2026-12-02T10:00:00.000Z" },
    ];
    sheets.readAnnouncementsFromSheets.mockImplementation(async () => mocks.collections.announcements);
  });

  it("returns only active verified mosques through the server read", async () => {
    const mosques = await getMosques();
    expect(mosques.map((mosque) => mosque.id)).toEqual(["m1"]);
  });

  it("never exposes private phone numbers or manager IDs to public clients", async () => {
    const [mosque] = await getMosques();
    expect(mosque.phone).toBeUndefined();
    expect(mosque.zimmedarId).toBeUndefined();
    expect(JSON.stringify(mosque)).not.toContain("98765");
    expect(JSON.stringify(mosque)).not.toContain("private-manager-uid");
  });

  it("returns only published, unexpired announcements", async () => {
    const announcements = await getAnnouncements("m1");
    expect(announcements.map((announcement) => announcement.id)).toEqual(["a1"]);
  });

  it("keeps city-wide announcements separate from mosque announcements", async () => {
    mocks.collections.announcements.push({
      id: "city-1",
      title: "City notice",
      body: "A public city-wide announcement",
      priority: "important",
      status: "published",
      publishedAt: "2026-12-10T11:00:00.000Z",
    });
    const announcements = await getCityAnnouncements();
    expect(announcements.map((announcement) => announcement.id)).toEqual(["city-1"]);
  });
});
