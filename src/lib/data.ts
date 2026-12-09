import type { Announcement, DailyPrayers, GlobalEvent, Mosque, MosqueEvent, PrayerSchedule } from "./types";

export const CITY = {
  name: "Moradabad",
  state: "Uttar Pradesh",
  country: "India",
  latitude: 28.84,
  longitude: 78.78,
  timezone: "Asia/Kolkata",
} as const;

// Preview records are intentionally explicit. Production pages read approved records from Firestore.
export const DEMO_MOSQUES: Mosque[] = [
  {
    id: "mcm-demo-jama",
    name: "Jama Masjid",
    address: "Near Jama Masjid, Katghar Road",
    locality: "Katghar",
    city: "Moradabad",
    state: "Uttar Pradesh",
    postalCode: "244001",
    latitude: 28.8389,
    longitude: 78.7728,
    googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=28.8389,78.7728",
    verified: true,
    active: true,
    facilities: ["Wudu area", "Wheelchair access", "Women's prayer space"],
    updatedAt: "2026-12-08T05:30:00+05:30",
  },
  {
    id: "mcm-demo-quba",
    name: "Masjid Quba",
    address: "Quba Masjid Road, Civil Lines",
    locality: "Civil Lines",
    city: "Moradabad",
    state: "Uttar Pradesh",
    postalCode: "244001",
    latitude: 28.8452,
    longitude: 78.7844,
    googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=28.8452,78.7844",
    verified: true,
    active: true,
    facilities: ["Wudu area", "Parking"],
    updatedAt: "2026-12-09T04:50:00+05:30",
  },
  {
    id: "mcm-demo-noor",
    name: "Masjid-e-Noor",
    address: "Noorani Colony, Near Market",
    locality: "Mughalpura",
    city: "Moradabad",
    state: "Uttar Pradesh",
    postalCode: "244001",
    latitude: 28.8295,
    longitude: 78.7617,
    googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=28.8295,78.7617",
    verified: true,
    active: true,
    facilities: ["Wudu area"],
    updatedAt: "2026-12-06T18:15:00+05:30",
  },
  {
    id: "mcm-demo-salam",
    name: "Masjid As-Salaam",
    address: "As-Salaam Colony, Main Road",
    locality: "Galshaheed",
    city: "Moradabad",
    state: "Uttar Pradesh",
    postalCode: "244001",
    latitude: 28.8531,
    longitude: 78.7933,
    googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=28.8531,78.7933",
    verified: true,
    active: true,
    facilities: ["Wudu area", "Cycle parking"],
    updatedAt: "2026-12-07T20:05:00+05:30",
  },
];

const base: DailyPrayers = {
  fajr: { azaan: "05:38", jamaat: "06:00" },
  sunrise: { azaan: "07:08" },
  dhuhr: { azaan: "12:18", jamaat: "13:30" },
  asr: { azaan: "15:22", jamaat: "16:00" },
  maghrib: { azaan: "17:31", jamaat: "17:40" },
  isha: { azaan: "18:52", jamaat: "20:00" },
};

export const DEMO_SCHEDULES: PrayerSchedule[] = DEMO_MOSQUES.map((mosque, index) => ({
  mosqueId: mosque.id,
  date: "2026-12-09",
  timings: {
    fajr: { azaan: base.fajr.azaan, jamaat: `0${5 + (index % 2)}:${index % 2 ? "45" : "55"}` },
    sunrise: base.sunrise,
    dhuhr: { azaan: base.dhuhr.azaan, jamaat: index === 1 ? "13:45" : "13:30" },
    asr: { azaan: base.asr.azaan, jamaat: index === 2 ? "16:15" : "16:00" },
    maghrib: { azaan: base.maghrib.azaan, jamaat: `17:${38 + index}` },
    isha: { azaan: base.isha.azaan, jamaat: index === 3 ? "20:15" : "20:00" },
  },
  source: "mosque-verified",
  updatedBy: "Preview Zimmedar",
  updatedAt: mosque.updatedAt,
}));

export const DEMO_MOSQUE_EVENTS: MosqueEvent[] = [
  {
    id: "event-demo-1",
    mosqueId: "mcm-demo-jama",
    title: "Weekly Qur’an reflection",
    description: "A short community gathering after Maghrib. Preview event record.",
    date: "2026-12-11",
    startTime: "18:15",
    endTime: "19:00",
    venue: "Jama Masjid, Katghar",
    status: "published",
  },
];

export const DEMO_GLOBAL_EVENTS: GlobalEvent[] = [
  {
    id: "global-demo-1",
    title: "Moradabad Community Learning Circle",
    description: "A city-level learning programme. This is a preview record for interface evaluation.",
    date: "2026-12-13",
    startTime: "10:00",
    endTime: "12:00",
    venue: "Community Hall, Civil Lines",
    city: "Moradabad",
    status: "published",
  },
];

export const DEMO_ANNOUNCEMENTS: Announcement[] = [
  {
    id: "announcement-demo-1",
    mosqueId: "mcm-demo-jama",
    title: "Jamaat timing update",
    body: "Please check the latest Jamaat schedule before leaving for the mosque.",
    priority: "important",
    publishedAt: "2026-12-09T06:00:00+05:30",
  },
];

export function getDemoMosque(id: string) {
  return DEMO_MOSQUES.find((mosque) => mosque.id === id);
}

export function getDemoSchedule(mosqueId: string) {
  return DEMO_SCHEDULES.find((schedule) => schedule.mosqueId === mosqueId);
}

export function mapsUrl(mosque: Pick<Mosque, "latitude" | "longitude" | "googleMapsUrl" | "address" | "name">) {
  if (mosque.googleMapsUrl) return mosque.googleMapsUrl;
  if (mosque.latitude != null && mosque.longitude != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${mosque.latitude},${mosque.longitude}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mosque.name} ${mosque.address}`)}`;
}
