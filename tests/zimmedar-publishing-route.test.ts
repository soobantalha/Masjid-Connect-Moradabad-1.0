// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const announcementRef = { id: "announcement-1" };
  const eventRef = { id: "event-1" };
  const mosqueRef = { id: "mcm-mbd-test", get: vi.fn() };
  const genericRef = { id: "generated" };
  const transaction = { get: vi.fn(), set: vi.fn() };
  const db = {
    collection: vi.fn(),
    runTransaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  return { announcementRef, eventRef, mosqueRef, genericRef, transaction, db };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time", delete: () => "delete-field" },
}));
const sheets = vi.hoisted(() => {
  class SheetsSyncError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  }
  return {
    SheetsSyncError,
    writeAnnouncementDirect: vi.fn(),
    readAnnouncementsFromSheets: vi.fn(async () => []),
    updateAnnouncementStatusDirect: vi.fn(async () => true),
    writeMosqueEventDirect: vi.fn(),
    readMosqueEventsFromSheets: vi.fn(async () => []),
    updateMosqueEventStatusDirect: vi.fn(async () => true),
    syncMosqueDirect: vi.fn(async () => true),
    recordManagerActivityDirect: vi.fn(async () => ({ row: 2 })),
  };
});
vi.mock("@/lib/google-sheets", () => sheets);
vi.mock("@/lib/privileged-auth", () => {
  class AccessError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  }
  return {
    AccessError,
    requireActiveZimmedarAccess: vi.fn(async () => ({
      uid: "zimmedar-uid",
      mosqueId: "mcm-mbd-test",
      profile: { status: "active" },
      auth: {},
      db: mocks.db,
    })),
  };
});

import { POST as publishAnnouncement } from "@/app/api/zimmedar/announcements/route";
import { PATCH as updateMosque } from "@/app/api/zimmedar/mosque/route";
import { POST as publishEvent } from "@/app/api/zimmedar/events/route";

function request(path: string, body: unknown, method = "POST") {
  return new Request(`https://mcm.example${path}`, {
    method,
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("Zimmedar publishing and mosque profile routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.db.collection.mockImplementation((name: string) => ({
      doc: vi.fn(() => {
        if (name === "announcements") return mocks.announcementRef;
        if (name === "mosque_events") return mocks.eventRef;
        if (name === "mosques") return mocks.mosqueRef;
        return mocks.genericRef;
      }),
    }));
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({ zimmedarId: "zimmedar-uid", name: "Old Masjid", verified: true, active: true }),
    });
    mocks.mosqueRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ zimmedarId: "zimmedar-uid", name: "New Masjid Name", verified: true, active: true }),
    });
  });

  it("publishes an announcement directly to Sheets for the server-assigned mosque", async () => {
    const response = await publishAnnouncement(request("/api/zimmedar/announcements", {
      title: "Jumuah update",
      body: "Jamaat begins at 1:30 PM.",
      priority: "important",
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      sheetsSynced: true,
      announcement: { mosqueId: "mcm-mbd-test", status: "published", title: "Jumuah update" },
    });
    expect(sheets.writeAnnouncementDirect).toHaveBeenCalledWith(expect.objectContaining({
      mosqueId: "mcm-mbd-test",
      title: "Jumuah update",
      status: "published",
    }));
    expect(sheets.recordManagerActivityDirect).toHaveBeenCalledWith(expect.objectContaining({
      mosqueId: "mcm-mbd-test",
      action: "announcement.published",
    }));
    expect(mocks.transaction.set).not.toHaveBeenCalled();
  });

  it("rejects a browser-supplied mosque ID", async () => {
    const response = await publishAnnouncement(request("/api/zimmedar/announcements", {
      title: "Cross mosque",
      body: "This must not be accepted.",
      mosqueId: "mcm-mbd-other",
    }));
    expect(response.status).toBe(400);
    expect(sheets.writeAnnouncementDirect).not.toHaveBeenCalled();
  });

  it("publishes a mosque event directly to Sheets with the session mosque", async () => {
    const response = await publishEvent(request("/api/zimmedar/events", {
      title: "Community iftar",
      description: "A community iftar after Maghrib.",
      date: "2026-12-15",
      startTime: "18:15",
      venue: "Main hall",
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, sheetsSynced: true, event: { mosqueId: "mcm-mbd-test", status: "published" } });
    expect(sheets.writeMosqueEventDirect).toHaveBeenCalledWith(expect.objectContaining({
      mosqueId: "mcm-mbd-test",
      title: "Community iftar",
      status: "published",
    }));
    expect(mocks.transaction.set).not.toHaveBeenCalled();
  });

  it("updates editable mosque fields without changing verification or ownership", async () => {
    const response = await updateMosque(request("/api/zimmedar/mosque", {
      name: "New Masjid Name",
      phone: null,
      facilities: ["Wudu area", "Parking"],
    }, "PATCH"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, mosque: { id: "mcm-mbd-test", name: "New Masjid Name" } });
    const update = mocks.transaction.set.mock.calls.find(([ref]) => ref === mocks.mosqueRef)?.[1];
    expect(update).toMatchObject({ name: "New Masjid Name", facilities: ["Wudu area", "Parking"] });
    expect(update).not.toHaveProperty("verified");
    expect(update).not.toHaveProperty("zimmedarId");
    expect(update).not.toHaveProperty("active");
  });

  it("denies editing a mosque assigned to another Zimmedar", async () => {
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({ zimmedarId: "another-zimmedar", name: "Other Masjid" }),
    });
    const response = await updateMosque(request("/api/zimmedar/mosque", { name: "Hijacked name" }, "PATCH"));
    expect(response.status).toBe(403);
    expect(mocks.transaction.set).not.toHaveBeenCalled();
  });
});
