import type { Announcement, DailyPrayers, GlobalEvent, Mosque, MosqueEvent, PrayerSchedule } from "./types";

export const CITY = {
  name: "Moradabad",
  state: "Uttar Pradesh",
  country: "India",
  latitude: 28.84,
  longitude: 78.78,
  timezone: "Asia/Kolkata",
} as const;

export function mapsUrl(mosque: Pick<Mosque, "latitude" | "longitude" | "googleMapsUrl" | "address" | "name">) {
  if (mosque.googleMapsUrl) return mosque.googleMapsUrl;
  if (mosque.latitude != null && mosque.longitude != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${mosque.latitude},${mosque.longitude}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mosque.name} ${mosque.address}`)}`;
}
