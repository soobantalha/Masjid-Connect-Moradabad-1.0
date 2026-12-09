import "server-only";

import { z, type ZodTypeAny } from "zod";
import type {
  Announcement,
  GlobalEvent,
  Mosque,
  MosqueEvent,
  PrayerSchedule,
} from "./types";
import {
  CITY,
  DEMO_ANNOUNCEMENTS,
  DEMO_GLOBAL_EVENTS,
  DEMO_MOSQUES,
  DEMO_MOSQUE_EVENTS,
  getDemoMosque,
  getDemoSchedule,
} from "./data";
import { calculateMoradabadPrayers, dateFromKey, dateKeyInMoradabad } from "./prayer";
import { isDemoMode, isFirebaseConfigured, publicFirebaseConfig } from "./env";
import {
  announcementSchema,
  globalEventSchema,
  mosqueEventSchema,
  mosqueSchema,
  prayerScheduleSchema,
} from "./schemas";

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

async function firestoreFetch(path: string) {
  if (!isFirebaseConfigured) return null;
  const base = `https://firestore.googleapis.com/v1/projects/${publicFirebaseConfig.projectId}/databases/(default)/documents`;
  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(
    `${base}/${path}${separator}key=${publicFirebaseConfig.apiKey}`,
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

async function listCollection<T extends ZodTypeAny>(
  collection: string,
  schema: T,
): Promise<z.infer<T>[]> {
  if (isDemoMode) return [];
  try {
    const result = await firestoreFetch(`${collection}?pageSize=500`);
    const documents = (result?.documents ?? []) as {
      name: string;
      fields?: Record<string, unknown>;
    }[];
    return documents.flatMap((document) => {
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
  if (isDemoMode) return null;
  try {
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
  if (isDemoMode) return DEMO_MOSQUES;
  const mosques = (await listCollection("mosques", mosqueSchema)) as Mosque[];
  return mosques
    .filter((mosque) => mosque.active && mosque.verified)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getMosque(id: string): Promise<Mosque | null> {
  if (isDemoMode) return getDemoMosque(id) ?? null;
  const mosque = (await getDocument(
    `mosques/${encodeURIComponent(id)}`,
    mosqueSchema,
  )) as Mosque | null;
  return mosque?.active && mosque.verified ? mosque : null;
}

export async function getSchedule(
  mosqueId: string,
  date = dateKeyInMoradabad(),
): Promise<PrayerSchedule> {
  if (isDemoMode) {
    return (
      getDemoSchedule(mosqueId) ?? {
        mosqueId,
        date,
        timings: calculateMoradabadPrayers(dateFromKey(date)),
        source: "calculated-estimate",
      }
    );
  }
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
  if (isDemoMode) {
    return DEMO_MOSQUE_EVENTS.filter(
      (event) =>
        event.status === "published" &&
        (!mosqueId || event.mosqueId === mosqueId) &&
        isCurrentOrUpcoming(event.date),
    );
  }
  const events = (await listCollection("mosque_events", mosqueEventSchema)) as MosqueEvent[];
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
  if (isDemoMode) {
    return DEMO_GLOBAL_EVENTS.filter(
      (event) => event.status === "published" && isCurrentOrUpcoming(event.date),
    );
  }
  const events = (await listCollection("global_events", globalEventSchema)) as GlobalEvent[];
  return events
    .filter(
      (event) =>
        event.status === "published" &&
        event.city === CITY.name &&
        isCurrentOrUpcoming(event.date),
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

export async function getAnnouncements(mosqueId?: string): Promise<Announcement[]> {
  const now = Date.now();
  const active = (item: Announcement) =>
    (!mosqueId || item.mosqueId === mosqueId) &&
    (!item.expiresAt || new Date(item.expiresAt).getTime() > now);
  if (isDemoMode) return DEMO_ANNOUNCEMENTS.filter(active);
  const announcements = (await listCollection(
    "announcements",
    announcementSchema,
  )) as Announcement[];
  return announcements
    .filter((item) => item.status === "published" && active(item))
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

export { isDemoMode };
