// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const globalRef = { id: "global-test", get: vi.fn(), set: vi.fn() };
  const logRef = { id: "notification-log", set: vi.fn() };
  const genericRef = { id: "generated", get: vi.fn(), set: vi.fn() };
  const auditAdd = vi.fn();
  const db = {
    collection: vi.fn((name: string) => {
      if (name === "global_events") return { doc: vi.fn(() => globalRef), add: auditAdd };
      if (name === "notification_logs") return { doc: vi.fn(() => logRef), add: auditAdd };
      if (name === "audit_logs") return { add: auditAdd, doc: vi.fn(() => genericRef) };
      return { doc: vi.fn(() => genericRef), add: auditAdd };
    }),
    runTransaction: vi.fn(),
  };
  const send = vi.fn();
  return { globalRef, logRef, genericRef, auditAdd, db, send };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time", delete: () => "delete-field" },
}));
vi.mock("firebase-admin/messaging", () => ({
  getMessaging: () => ({ send: mocks.send }),
}));
const sheets = vi.hoisted(() => ({
  writeAnnouncementDirect: vi.fn(async () => ({ spreadsheetId: "sheet", tab: "ANNOUNCEMENTS", row: 2 })),
  writeGlobalEventDirect: vi.fn(async () => ({ spreadsheetId: "sheet", tab: "CITY_EVENTS", row: 2 })),
  deleteGlobalEventDirect: vi.fn(async () => true),
  writeNotificationDirect: vi.fn(async () => ({ spreadsheetId: "sheet", tab: "NOTIFICATIONS", row: 2 })),
  syncMosqueDirect: vi.fn(async () => true),
  readAnnouncementsFromSheets: vi.fn(async () => []),
  deleteAnnouncementDirect: vi.fn(async () => true),
  updateAnnouncementStatusDirect: vi.fn(async () => true),
  readMosqueEventsFromSheets: vi.fn(async () => []),
  deleteMosqueEventDirect: vi.fn(async () => true),
  updateMosqueEventStatusDirect: vi.fn(async () => true),
  recordManagerActivityDirect: vi.fn(async () => ({ row: 2 })),
  writeAdminSettingsDirect: vi.fn(async () => ({ spreadsheetId: "sheet", tab: "PLATFORM_SETTINGS", row: 2 })),
  writeAdSettingsDirect: vi.fn(async () => ({ spreadsheetId: "sheet", tab: "AD_SETTINGS", row: 2 })),
}));
vi.mock("@/lib/google-sheets", () => sheets);
vi.mock("@/lib/privileged-auth", () => {
  class AccessError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  }
  return {
    AccessError,
    requireAdminAccess: vi.fn(async () => ({
      uid: "admin-uid",
      email: "admin@example.com",
      displayName: "Admin",
      role: "super_admin",
      permissions: [],
      isSuperAdmin: true,
      auth: {},
      db: mocks.db,
    })),
    requireSuperAdminAccess: vi.fn(async () => ({ uid: "admin-uid", auth: {}, db: mocks.db })),
  };
});

import { POST } from "@/app/api/admin/publish/route";

function post(body: unknown) {
  return new Request("https://mcm.example/api/admin/publish", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("Super Admin server-side publishing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.globalRef.get.mockResolvedValue({ exists: false, data: () => undefined });
    mocks.globalRef.set.mockResolvedValue(undefined);
    mocks.logRef.set.mockResolvedValue(undefined);
    mocks.genericRef.get.mockResolvedValue({ exists: false, data: () => undefined });
    mocks.genericRef.set.mockResolvedValue(undefined);
    mocks.send.mockResolvedValue("fcm-message-id");
  });

  it("persists a global city event before reporting success", async () => {
    const response = await POST(post({
      action: "saveGlobalEvent",
      event: {
        title: "City education day",
        description: "A city-wide educational programme.",
        date: "2026-12-20",
        startTime: "10:00",
        venue: "Town Hall",
      },
    }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({ success: true, event: { city: "Moradabad", status: "published" } });
    expect(result.event.id).toMatch(/^global-[a-f0-9]{12}$/);
    expect(mocks.globalRef.set).toHaveBeenCalledWith(expect.objectContaining({
      title: "City education day",
      city: "Moradabad",
      status: "published",
    }), { merge: true });
  });

  it("rejects invalid global settings without writing them", async () => {
    const response = await POST(post({
      action: "updateAdminSettings",
      settings: {
        reminderDays: 3,
        warningDays: 7,
        inactiveDays: 15,
        reliabilityWeights: { verification: 20, freshness: 20, activity: 20, completeness: 20, events: 19 },
        calculationMethod: "Karachi",
        asrMethod: "Hanafi",
      },
    }));
    expect(response.status).toBe(400);
    expect(mocks.genericRef.set).not.toHaveBeenCalled();
  });

  it("automatically mirrors valid global settings to Google Sheets", async () => {
    const response = await POST(post({
      action: "updateAdminSettings",
      settings: {
        reminderDays: 3,
        warningDays: 7,
        inactiveDays: 15,
        reliabilityWeights: { verification: 25, freshness: 30, activity: 15, completeness: 20, events: 10 },
        calculationMethod: "Karachi (Fajr 18°, Isha 18°)",
        asrMethod: "Hanafi",
        adsWeb: false,
        testAds: true,
        autoMaghrib: true,
        autoMaghribJamaat: true,
        maghribAdjustmentMinutes: 0,
      },
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, sheetsSynced: true });
    expect(sheets.writeAdminSettingsDirect).toHaveBeenCalledWith(expect.objectContaining({
      autoMaghrib: true,
      maghribAdjustmentMinutes: 0,
    }), "admin-uid");
  });

  it("publishes a city-wide announcement without attaching a mosque", async () => {
    const response = await POST(post({
      action: "saveAnnouncement",
      announcement: {
        title: "City announcement",
        body: "A genuine public update for Moradabad.",
        priority: "important",
        status: "published",
        mosqueId: null,
      },
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, sheetsSynced: true, announcement: { id: expect.any(String) } });
    expect(sheets.writeAnnouncementDirect).toHaveBeenCalledWith(expect.objectContaining({
      title: "City announcement",
      status: "published",
      mosqueId: undefined,
    }));
    expect(sheets.recordManagerActivityDirect).toHaveBeenCalledWith(expect.objectContaining({
      action: "announcement.created",
      mosqueId: "city",
    }));
  });

  it("does not claim FCM delivery when messaging rejects the request", async () => {
    mocks.send.mockRejectedValue(new Error("FCM disabled"));
    const response = await POST(post({
      action: "sendAdminNotification",
      title: "Schedule notice",
      body: "Please review the latest schedule.",
      audience: "city",
      priority: "normal",
    }));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ status: "failed", notificationId: "notification-log" });
    expect(mocks.logRef.set).toHaveBeenCalledWith(expect.objectContaining({ status: "failed" }), { merge: true });
  });
});
