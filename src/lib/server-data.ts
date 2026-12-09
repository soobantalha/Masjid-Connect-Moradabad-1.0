import "server-only";
import type { Announcement, GlobalEvent, Mosque, MosqueEvent, PrayerSchedule } from "./types";
import { CITY, DEMO_ANNOUNCEMENTS, DEMO_GLOBAL_EVENTS, DEMO_MOSQUES, DEMO_MOSQUE_EVENTS, getDemoMosque, getDemoSchedule } from "./data";
import { calculateMoradabadPrayers, dateKeyInMoradabad } from "./prayer";
import { isDemoMode, isFirebaseConfigured, publicFirebaseConfig } from "./env";

function decode(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if ("stringValue" in record) return record.stringValue;
  if ("integerValue" in record) return Number(record.integerValue);
  if ("doubleValue" in record) return Number(record.doubleValue);
  if ("booleanValue" in record) return Boolean(record.booleanValue);
  if ("timestampValue" in record) return record.timestampValue;
  if ("nullValue" in record) return null;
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
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
}

async function firestoreFetch(path: string) {
  if (!isFirebaseConfigured) return null;
  const base = `https://firestore.googleapis.com/v1/projects/${publicFirebaseConfig.projectId}/databases/(default)/documents`;
  const response = await fetch(`${base}/${path}${path.includes("?") ? "&" : "?"}key=${publicFirebaseConfig.apiKey}`, { next: { revalidate: 60 } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Firestore public read failed (${response.status}).`);
  return response.json();
}

async function listCollection<T>(collection: string): Promise<(T & { id: string })[]> {
  if (isDemoMode) return [];
  try {
    const result = await firestoreFetch(`${collection}?pageSize=500`);
    const documents = (result?.documents ?? []) as { name: string; fields?: Record<string, unknown> }[];
    return documents.map((document) => ({ id: document.name.split("/").pop()!, ...decodeFields(document.fields ?? {}) }) as T & { id: string });
  } catch (error) {
    console.error(`Unable to read ${collection}:`, error);
    return [];
  }
}

async function getDocument<T>(path: string): Promise<(T & { id: string }) | null> {
  if (isDemoMode) return null;
  try {
    const result = await firestoreFetch(path);
    if (!result?.fields) return null;
    return { id: result.name.split("/").pop(), ...decodeFields(result.fields) } as T & { id: string };
  } catch (error) {
    console.error(`Unable to read ${path}:`, error);
    return null;
  }
}

export async function getMosques(): Promise<Mosque[]> {
  if (isDemoMode) return DEMO_MOSQUES;
  const mosques = await listCollection<Mosque>("mosques");
  return mosques.filter((mosque) => mosque.active && mosque.verified).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getMosque(id: string): Promise<Mosque | null> {
  if (isDemoMode) return getDemoMosque(id) ?? null;
  return getDocument<Mosque>(`mosques/${encodeURIComponent(id)}`);
}

export async function getSchedule(mosqueId: string, date = dateKeyInMoradabad()): Promise<PrayerSchedule> {
  if (isDemoMode) {
    return getDemoSchedule(mosqueId) ?? { mosqueId, date, timings: calculateMoradabadPrayers(), source: "calculated-estimate" };
  }
  const stored = await getDocument<PrayerSchedule>(`prayer_times/${encodeURIComponent(`${mosqueId}_${date}`)}`);
  return stored ?? { mosqueId, date, timings: calculateMoradabadPrayers(), source: "calculated-estimate" };
}

export async function getMosqueEvents(mosqueId?: string): Promise<MosqueEvent[]> {
  if (isDemoMode) return DEMO_MOSQUE_EVENTS.filter((event) => event.status === "published" && (!mosqueId || event.mosqueId === mosqueId));
  const events = await listCollection<MosqueEvent>("mosque_events");
  return events.filter((event) => event.status === "published" && (!mosqueId || event.mosqueId === mosqueId)).sort((a, b) => a.date.localeCompare(b.date));
}

export async function getGlobalEvents(): Promise<GlobalEvent[]> {
  if (isDemoMode) return DEMO_GLOBAL_EVENTS.filter((event) => event.status === "published");
  const events = await listCollection<GlobalEvent>("global_events");
  return events.filter((event) => event.status === "published" && event.city === CITY.name).sort((a, b) => a.date.localeCompare(b.date));
}

export async function getAnnouncements(mosqueId?: string): Promise<Announcement[]> {
  if (isDemoMode) return DEMO_ANNOUNCEMENTS.filter((item) => !mosqueId || item.mosqueId === mosqueId);
  const announcements = await listCollection<Announcement>("announcements");
  return announcements.filter((item) => item.status === "published" && (!mosqueId || item.mosqueId === mosqueId)).sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

export { isDemoMode };
