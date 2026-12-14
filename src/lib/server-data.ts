import "server-only";

import { z, type ZodTypeAny } from "zod";
import type {
  Announcement,
  GlobalEvent,
  Mosque,
  MosqueEvent,
  PrayerSchedule,
} from "./types";
import { CITY } from "./data";
import {
  applyAutomaticMaghrib,
  calculateMoradabadPrayers,
  dateFromKey,
  dateKeyInMoradabad,
  DEFAULT_MAGHRIB_AUTOMATION,
  type MaghribAutomationSettings,
} from "./prayer";
import { isFirebaseConfigured, publicFirebaseConfig } from "./env";
import { getFirebaseAdminDb } from "./firebase-admin";
import { unstable_cache } from "next/cache";
import { readAnnouncementsFromSheets, readCityEventsFromSheets, readMosqueEventsFromSheets } from "./google-sheets";
import {
  globalEventSchema,
  mosqueSchema,
  prayerScheduleSchema,
} from "./schemas";

function normalize(value: unknown): unknown {
  if (value == null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if ("toDate" in value && typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (Array.isArray(value)) return value.map(normalize);
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, normalize(item)]),
  );
}

function decode(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if ("stringValue" in record) return record.stringValue;
  if ("integerValue" in record) return Number(record.integerValue);
  if ("doubleValue" in record) return Number(record.doubleValue);
  if ("booleanValue" in record) return Boolean(record.booleanValue);
  if ("timestampValue" in record) return record.timestampValue;
  if ("nullValue" in record) return undefined;
  if ("geoPointValue" in record) {
    const point = record.geoPointValue as { latitude?: number; longitude?: number };
    return { latitude: point.latitude, longitude: point.longitude };
  }
  if ("arrayValue" in record) {
    const array = record.arrayValue as { values?: unknown[] };
    return (array.values ?? []).map(decode);
  }
  if ("mapValue" in record) {
    const map = record.mapValue as { fields?: Record<string, unknown> };
    return decodeFields(map.fields ?? {});
  }
  return value;
}

function decodeFields(fields: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(fields)
      .map(([key, value]) => [key, decode(value)] as const)
      .filter(([, value]) => value !== undefined),
  );
}

function parseDocument<T extends ZodTypeAny>(
  schema: T,
  value: unknown,
  path: string,
): z.infer<T> | null {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  console.warn(`Ignoring malformed Firestore document at ${path}.`);
  return null;
}

function encodeFilterValue(value: unknown) {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  return { stringValue: String(value) };
}

type RestFilter = { field: string; value: string | number | boolean };

function restBase() {
  return `https://firestore.googleapis.com/v1/projects/${publicFirebaseConfig.projectId}/databases/(default)/documents`;
}

/**
 * Public reads use a filtered Firestore query. Unfiltered collection reads are
 * rejected by the production rules because rules are not filters.
 */
async function firestoreQuery(collection: string, filters: RestFilter[]) {
  if (!isFirebaseConfigured) return null;
  const where = filters.length === 1
    ? {
        fieldFilter: {
          field: { fieldPath: filters[0].field },
          op: "EQUAL",
          value: encodeFilterValue(filters[0].value),
        },
      }
    : {
        compositeFilter: {
          op: "AND",
          filters: filters.map((filter) => ({
            fieldFilter: {
              field: { fieldPath: filter.field },
              op: "EQUAL",
              value: encodeFilterValue(filter.value),
            },
          })),
        },
      };
  const response = await fetch(
    `${restBase()}:runQuery?key=${publicFirebaseConfig.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collection }],
          ...(filters.length ? { where } : {}),
          limit: 1000,
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!response.ok) throw new Error(`Firestore public query failed (${response.status}).`);
  const rows = await response.json() as { document?: { name: string; fields?: Record<string, unknown> } }[];
  return rows.filter((row) => row.document).map((row) => row.document!);
}

async function firestoreFetch(path: string) {
  if (!isFirebaseConfigured) return null;
  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(
    `${restBase()}/${path}${separator}key=${publicFirebaseConfig.apiKey}`,
    {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(8_000),
      headers: { Accept: "application/json" },
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Firestore public read failed (${response.status}).`);
  return response.json();
}

async function adminDocuments(collection: string, filters: RestFilter[], strict = false) {
  const db = getFirebaseAdminDb();
  if (!db) return null;
  try {
    let query: FirebaseFirestore.Query = db.collection(collection);
    for (const filter of filters) query = query.where(filter.field, "==", filter.value);
    const snap = await query.limit(1000).get();
    return snap.docs.map((doc) => ({ id: doc.id, data: normalize(doc.data()) as Record<string, unknown> }));
  } catch (error) {
    console.error(`Unable to read ${collection} with Admin SDK:`, error instanceof Error ? error.message : "unknown error");
    if (strict) throw error;
    return null;
  }
}

async function adminDocument(path: string) {
  const db = getFirebaseAdminDb();
  if (!db) return null;
  try {
    const snap = await db.doc(path).get();
    if (!snap.exists) return null;
    return { id: snap.id, data: normalize(snap.data()) as Record<string, unknown> };
  } catch (error) {
    console.error(`Unable to read ${path} with Admin SDK:`, error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

async function listCollection<T extends ZodTypeAny>(
  collection: string,
  schema: T,
  filters: RestFilter[] = [],
  strict = false,
): Promise<z.infer<T>[]> {
  if (!isFirebaseConfigured && !getFirebaseAdminDb()) return [];
  try {
    const admin = await adminDocuments(collection, filters, strict);
    if (admin) {
      return admin.flatMap(({ id, data }) => {
        const parsed = parseDocument(schema, { id, ...data }, `${collection}/${id}`);
        return parsed ? [parsed] : [];
      });
    }
    const documents = await firestoreQuery(collection, filters);
    return (documents ?? []).flatMap((document) => {
      const id = document.name.split("/").pop();
      if (!id) return [];
      const parsed = parseDocument(
        schema,
        { id, ...decodeFields(document.fields ?? {}) },
        `${collection}/${id}`,
      );
      return parsed ? [parsed] : [];
    });
  } catch (error) {
    console.error(`Unable to read ${collection}:`, error instanceof Error ? error.message : "unknown error");
    if (strict) throw error;
    return [];
  }
}

async function getDocument<T extends ZodTypeAny>(
  path: string,
  schema: T,
): Promise<z.infer<T> | null> {
  if (!isFirebaseConfigured && !getFirebaseAdminDb()) return null;
  try {
    const admin = await adminDocument(path);
    if (admin) {
      return parseDocument(schema, { id: admin.id, ...admin.data }, path);
    }
    const result = await firestoreFetch(path);
    if (!result?.fields) return null;
    return parseDocument(
      schema,
      { id: result.name.split("/").pop(), ...decodeFields(result.fields) },
      path,
    );
  } catch (error) {
    console.error(`Unable to read ${path}:`, error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

function isCurrentOrUpcoming(date: string, today = dateKeyInMoradabad()) {
  return date >= today;
}

/**
 * Public pages and client components must never receive private operational
 * contact details. The full record stays available to authorised server
 * routes; public rendering receives only directory-safe fields.
 */
function publicMosque(mosque: Mosque): Mosque {
  const { phone: _privatePhone, zimmedarId: _privateManagerId, ...safe } = mosque;
  return safe;
}

async function loadMosqueDirectory(): Promise<Mosque[]> {
  const mosques = (await listCollection("mosques", mosqueSchema, [
    { field: "active", value: true },
    { field: "verified", value: true },
  ], true)) as Mosque[];
  return mosques
    .filter((mosque) => mosque.active && mosque.verified)
    .map(publicMosque)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The approved mosque directory is a persistent, long-lived server snapshot.
 * Public pages do not query the mosque collection on every visit: privileged
 * mosque writes invalidate the `mosques` tag and the in-process snapshot
 * immediately, while the weekly timer is only a safety refresh. The last
 * successful non-empty snapshot remains available if a later refresh fails.
 */
const cachedMosqueDirectory = unstable_cache(
  loadMosqueDirectory,
  ["public-mosque-directory-v4-reconnected"],
  { revalidate: 7 * 24 * 60 * 60, tags: ["mosques"] },
);
let mosqueMemorySnapshot: { expiresAt: number; rows: Mosque[] } | null = null;
const MOSQUE_MEMORY_TTL_MS = 60 * 60 * 1000;

export async function getMosques(): Promise<Mosque[]> {
  const now = Date.now();
  if (mosqueMemorySnapshot && mosqueMemorySnapshot.expiresAt > now) {
    return mosqueMemorySnapshot.rows;
  }
  try {
    const rows = process.env.NODE_ENV === "test"
      ? await loadMosqueDirectory()
      : await cachedMosqueDirectory();
    if (rows.length > 0 || !mosqueMemorySnapshot) {
      mosqueMemorySnapshot = { expiresAt: now + MOSQUE_MEMORY_TTL_MS, rows };
    }
    return rows.length > 0 || !mosqueMemorySnapshot ? rows : mosqueMemorySnapshot.rows;
  } catch (error) {
    console.error("Unable to refresh the cached mosque directory", error instanceof Error ? error.message : "unknown error");
    return mosqueMemorySnapshot?.rows ?? [];
  }
}

export function clearPublicDataCaches() {
  mosqueMemorySnapshot = null;
  announcementMemorySnapshot = null;
  mosqueEventMemorySnapshot = null;
  cityEventMemorySnapshot = null;
}

export async function getMosque(id: string): Promise<Mosque | null> {
  const mosque = (await getMosques()).find((item) => item.id === id);
  return mosque?.active && mosque.verified ? mosque : null;
}

async function maghribAutomationSettings(): Promise<MaghribAutomationSettings> {
  const db = getFirebaseAdminDb();
  if (!db) return DEFAULT_MAGHRIB_AUTOMATION;
  try {
    const snap = await db.collection("admin_settings").doc("global").get();
    if (!snap.exists) return DEFAULT_MAGHRIB_AUTOMATION;
    const data = snap.data() ?? {};
    return {
      enabled: data.autoMaghrib !== false,
      adjustJamaat: data.autoMaghribJamaat !== false,
      adjustmentMinutes: typeof data.maghribAdjustmentMinutes === "number"
        ? Math.max(-15, Math.min(15, Math.round(data.maghribAdjustmentMinutes)))
        : 0,
    };
  } catch {
    // Public prayer times must remain available if the optional settings read
    // is unavailable. The default is automatic daily Maghrib for Moradabad.
    return DEFAULT_MAGHRIB_AUTOMATION;
  }
}

async function latestVerifiedSchedule(mosqueId: string, date: string) {
  const schedules = await listCollection(
    "prayer_times",
    prayerScheduleSchema,
    [{ field: "mosqueId", value: mosqueId }],
  );
  return schedules
    .filter((schedule) => schedule.source === "mosque-verified" && schedule.date <= date)
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date);
      if (byDate !== 0) return byDate;
      return String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? ""));
    })[0] ?? null;
}

/**
 * A verified manual publication is a persistent schedule: future dates keep
 * those manually entered values until another authorised publication replaces
 * them. Maghrib is the deliberate exception and is recalculated for every
 * requested Moradabad day (unless the Super Admin disables automation).
 */
export async function getSchedule(
  mosqueId: string,
  date = dateKeyInMoradabad(),
): Promise<PrayerSchedule> {
  const stored = (await getDocument(
    `prayer_times/${encodeURIComponent(`${mosqueId}_${date}`)}`,
    prayerScheduleSchema,
  )) as PrayerSchedule | null;
  const verifiedToday = stored?.source === "mosque-verified" ? stored : null;
  const base = verifiedToday ?? await latestVerifiedSchedule(mosqueId, date);
  if (!base) {
    return {
      mosqueId,
      date,
      timings: calculateMoradabadPrayers(dateFromKey(date)),
      source: "calculated-estimate",
    };
  }
  const automation = await maghribAutomationSettings();
  const updatedAt = base.updatedAt instanceof Date ? base.updatedAt.toISOString() : base.updatedAt;
  return {
    mosqueId,
    date,
    timings: applyAutomaticMaghrib(base.timings, dateFromKey(date), automation),
    source: base.source,
    ...(base.updatedBy ? { updatedBy: base.updatedBy } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    maghribAutomatic: automation.enabled,
  };
}

let mosqueEventMemorySnapshot: { expiresAt: number; rows: MosqueEvent[] } | null = null;
const EVENT_MEMORY_TTL_MS = 60 * 1000;

const cachedMosqueEvents = unstable_cache(
  async () => readMosqueEventsFromSheets({ includeAll: true, strict: true }),
  ["public-mosque-events-v2-reconnected"],
  { revalidate: 5 * 60, tags: ["events"] },
);

export async function getMosqueEvents(mosqueId?: string): Promise<MosqueEvent[]> {
  const now = Date.now();
  let events: MosqueEvent[];
  if (mosqueEventMemorySnapshot && mosqueEventMemorySnapshot.expiresAt > now) {
    events = mosqueEventMemorySnapshot.rows;
  } else {
    try {
      const rows = process.env.NODE_ENV === "test"
        ? await readMosqueEventsFromSheets({ includeAll: true, strict: true })
        : await cachedMosqueEvents();
      events = rows as MosqueEvent[];
      mosqueEventMemorySnapshot = { expiresAt: now + EVENT_MEMORY_TTL_MS, rows: events };
    } catch (error) {
      console.error("Unable to refresh mosque events from Google Sheets", error instanceof Error ? error.message : "unknown error");
      events = mosqueEventMemorySnapshot?.rows ?? [];
    }
  }
  return events
    .filter(
      (event) =>
        event.status === "published" &&
        (!mosqueId || event.mosqueId === mosqueId) &&
        isCurrentOrUpcoming(event.date),
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

let cityEventMemorySnapshot: { expiresAt: number; rows: GlobalEvent[] } | null = null;
const CITY_EVENT_MEMORY_TTL_MS = 60 * 1000;

const cachedCityEvents = unstable_cache(
  async () => readCityEventsFromSheets({ includeAll: true, strict: true }),
  ["public-city-events-v2-reconnected"],
  { revalidate: 5 * 60, tags: ["events"] },
);

export async function getGlobalEvents(): Promise<GlobalEvent[]> {
  // City events are written directly to the workbook on publication. Keep the
  // older Firestore read as a fallback for legacy records and merge by ID.
  let sheetEvents: GlobalEvent[] = [];
  const now = Date.now();
  if (cityEventMemorySnapshot && cityEventMemorySnapshot.expiresAt > now) {
    sheetEvents = cityEventMemorySnapshot.rows;
  } else {
    try {
      const rows = process.env.NODE_ENV === "test"
        ? await readCityEventsFromSheets({ includeAll: true, strict: true })
        : await cachedCityEvents();
      sheetEvents = rows;
      cityEventMemorySnapshot = { expiresAt: now + CITY_EVENT_MEMORY_TTL_MS, rows };
    } catch (error) {
      console.error("Unable to refresh city events from Google Sheets", error instanceof Error ? error.message : "unknown error");
      sheetEvents = cityEventMemorySnapshot?.rows ?? [];
    }
  }
  const firestoreEvents = (await listCollection("global_events", globalEventSchema, [
    { field: "status", value: "published" },
    { field: "city", value: CITY.name },
  ])) as GlobalEvent[];
  const merged = new Map<string, GlobalEvent>();
  for (const event of firestoreEvents) merged.set(event.id, event);
  for (const event of sheetEvents) merged.set(event.id, event);
  return Array.from(merged.values())
    .filter(
      (event) =>
        event.status === "published" &&
        event.city === CITY.name &&
        isCurrentOrUpcoming(event.date),
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

function visibleAnnouncement(item: Announcement, now: number) {
  return item.status === "published"
    && (!item.expiresAt || new Date(item.expiresAt).getTime() > now);
}

let announcementMemorySnapshot: { expiresAt: number; rows: Announcement[] } | null = null;
const ANNOUNCEMENT_MEMORY_TTL_MS = 60 * 1000;

const cachedAnnouncements = unstable_cache(
  async () => readAnnouncementsFromSheets({ includeAll: true, strict: true }),
  ["public-announcements-v2-reconnected"],
  { revalidate: 5 * 60, tags: ["announcements"] },
);

async function allPublicAnnouncements() {
  const now = Date.now();
  if (announcementMemorySnapshot && announcementMemorySnapshot.expiresAt > now) {
    return announcementMemorySnapshot.rows;
  }
  try {
    const rows = process.env.NODE_ENV === "test"
      ? await readAnnouncementsFromSheets({ includeAll: true, strict: true })
      : await cachedAnnouncements();
    announcementMemorySnapshot = { expiresAt: now + ANNOUNCEMENT_MEMORY_TTL_MS, rows };
    return rows;
  } catch (error) {
    console.error("Unable to refresh announcements from Google Sheets", error instanceof Error ? error.message : "unknown error");
    return announcementMemorySnapshot?.rows ?? [];
  }
}

export async function getAnnouncements(mosqueId?: string): Promise<Announcement[]> {
  const now = Date.now();
  return (await allPublicAnnouncements())
    .filter(
      (item) =>
        visibleAnnouncement(item, now) &&
        (!mosqueId || item.mosqueId === mosqueId),
    )
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

/** City-wide announcements deliberately have no mosqueId. */
export async function getCityAnnouncements(): Promise<Announcement[]> {
  const now = Date.now();
  return (await allPublicAnnouncements())
    .filter((item) => visibleAnnouncement(item, now) && !item.mosqueId)
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}
