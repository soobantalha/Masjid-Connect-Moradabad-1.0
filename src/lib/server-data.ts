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
import { calculateMoradabadPrayers, dateFromKey, dateKeyInMoradabad } from "./prayer";
import { isFirebaseConfigured, publicFirebaseConfig } from "./env";
import { getFirebaseAdminDb } from "./firebase-admin";
import {
  announcementSchema,
  globalEventSchema,
  mosqueEventSchema,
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

async function adminDocuments(collection: string, filters: RestFilter[]) {
  const db = getFirebaseAdminDb();
  if (!db) return null;
  try {
    let query: FirebaseFirestore.Query = db.collection(collection);
    for (const filter of filters) query = query.where(filter.field, "==", filter.value);
    const snap = await query.limit(1000).get();
    return snap.docs.map((doc) => ({ id: doc.id, data: normalize(doc.data()) as Record<string, unknown> }));
  } catch (error) {
    console.error(`Unable to read ${collection} with Admin SDK:`, error instanceof Error ? error.message : "unknown error");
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
): Promise<z.infer<T>[]> {
  if (!isFirebaseConfigured && !getFirebaseAdminDb()) return [];
  try {
    const admin = await adminDocuments(collection, filters);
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

export async function getMosques(): Promise<Mosque[]> {
  const mosques = (await listCollection("mosques", mosqueSchema, [
    { field: "active", value: true },
    { field: "verified", value: true },
  ])) as Mosque[];
  return mosques
    .filter((mosque) => mosque.active && mosque.verified)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getMosque(id: string): Promise<Mosque | null> {
  const mosque = (await getDocument(`mosques/${encodeURIComponent(id)}`, mosqueSchema)) as Mosque | null;
  return mosque?.active && mosque.verified ? mosque : null;
}

export async function getSchedule(
  mosqueId: string,
  date = dateKeyInMoradabad(),
): Promise<PrayerSchedule> {
  const stored = (await getDocument(
    `prayer_times/${encodeURIComponent(`${mosqueId}_${date}`)}`,
    prayerScheduleSchema,
  )) as PrayerSchedule | null;
  return (
    stored ?? {
      mosqueId,
      date,
      timings: calculateMoradabadPrayers(dateFromKey(date)),
      source: "calculated-estimate",
    }
  );
}

export async function getMosqueEvents(mosqueId?: string): Promise<MosqueEvent[]> {
  const filters: RestFilter[] = [{ field: "status", value: "published" }];
  if (mosqueId) filters.push({ field: "mosqueId", value: mosqueId });
  const events = (await listCollection("mosque_events", mosqueEventSchema, filters)) as MosqueEvent[];
  return events
    .filter(
      (event) =>
        event.status === "published" &&
        (!mosqueId || event.mosqueId === mosqueId) &&
        isCurrentOrUpcoming(event.date),
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

export async function getGlobalEvents(): Promise<GlobalEvent[]> {
  const events = (await listCollection("global_events", globalEventSchema, [
    { field: "status", value: "published" },
    { field: "city", value: CITY.name },
  ])) as GlobalEvent[];
  return events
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

export async function getAnnouncements(mosqueId?: string): Promise<Announcement[]> {
  const now = Date.now();
  const filters: RestFilter[] = [{ field: "status", value: "published" }];
  if (mosqueId) filters.push({ field: "mosqueId", value: mosqueId });
  const announcements = (await listCollection("announcements", announcementSchema, filters)) as Announcement[];
  return announcements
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
  const announcements = (await listCollection("announcements", announcementSchema, [
    { field: "status", value: "published" },
  ])) as Announcement[];
  return announcements
    .filter((item) => visibleAnnouncement(item, now) && !item.mosqueId)
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}
