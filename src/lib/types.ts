import type { Locale } from "./i18n";

export type PrayerName = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";
export type VerificationStatus = "pending" | "verified" | "rejected" | "suspended" | "revoked";
export type ReliabilityStatus = "updated" | "pending" | "attention" | "inactive";
export type PublicationStatus = "draft" | "published" | "archived";

export interface PrayerTime {
  azaan: string;
  jamaat?: string;
}

export type DailyPrayers = Record<PrayerName, PrayerTime>;

export interface Mosque {
  id: string;
  name: string;
  address: string;
  locality: string;
  city: string;
  state: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  googleMapsUrl?: string;
  /** Private operational phone. Never exposed in the public directory. */
  phone?: string;
  /** Explicitly public contact shown on the mosque page and directory. */
  publicContactName?: string;
  publicContactPhone?: string;
  verified: boolean;
  active: boolean;
  zimmedarId?: string;
  updatedAt?: string;
  lastPrayerUpdateAt?: string;
  /** Optional public leadership and community-service details. */
  imamName?: string;
  mutawalliName?: string;
  maktabAvailable?: boolean;
  maktabDetails?: string;
  janazahAvailable?: boolean;
  charpaiAvailable?: boolean;
  charpaiCount?: number;
  facilities?: string[];
}

export interface PrayerSchedule {
  mosqueId: string;
  date: string;
  timings: DailyPrayers;
  source: "mosque-verified" | "calculated-estimate";
  updatedBy?: string;
  updatedAt?: string;
  /** True when Maghrib is advanced by the Super Admin's daily automation. */
  maghribAutomatic?: boolean;
}

export interface MosqueEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime?: string;
  venue: string;
  mosqueId: string;
  status: PublicationStatus;
}

export interface GlobalEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime?: string;
  venue: string;
  city: string;
  status: PublicationStatus;
}

export interface Announcement {
  id: string;
  mosqueId?: string;
  title: string;
  body: string;
  priority: "normal" | "important" | "emergency";
  status?: "published" | "draft" | "archived";
  publishedAt: string;
  expiresAt?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VisitorProfile {
  id: string;
  name: string;
  preferredMosqueId?: string;
  preferredMosqueName?: string;
  locale?: Locale;
  consentToSheets?: boolean;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
  lastVisitAt?: string;
  visitCount?: number;
  mostOpenedTab?: string;
  lastMosqueId?: string;
  lastMosqueName?: string;
  lastTab?: string;
  tabSummary?: string;
}

export interface ZimmedarRequest {
  id: string;
  fullName: string;
  email?: string;
  emailVerified?: boolean;
  authProvider?: string;
  mobilePrivate: string;
  mosqueName: string;
  mosqueAddress: string;
  position: string;
  applicantRole?: string;
  imamName?: string;
  mutawalliName?: string;
  maktabAvailable?: boolean;
  maktabDetails?: string;
  janazahAvailable?: boolean;
  charpaiAvailable?: boolean;
  charpaiCount?: number;
  facilities?: string[];
  mosqueOfficialPhone?: string;
  publicContactName?: string;
  publicContactPhone?: string;
  googleMapsUrl?: string;
  latitude?: number;
  longitude?: number;
  locality?: string;
  ownerUid?: string;
  mosqueId?: string | null;
  status: "pending" | "approved" | "rejected" | "evidence-requested" | "suspended" | "revoked";
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorId: string;
  actorEmail?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  createdAt: string;
}

export interface VisitorPreferences {
  locale: Locale;
  theme: "light" | "dark" | "system";
  textScale: "normal" | "large";
  favouriteMosqueId?: string;
  optionalName?: string;
  notifications: {
    prayerChanges: boolean;
    events: boolean;
    announcements: boolean;
    emergency: boolean;
  };
}

export const DEFAULT_PREFERENCES: VisitorPreferences = {
  locale: "en",
  theme: "system",
  textScale: "normal",
  notifications: { prayerChanges: true, events: true, announcements: true, emergency: true },
};

export const PRAYER_LABELS: Record<PrayerName, { en: string; ur: string; ar: string; arabic: string }> = {
  fajr: { en: "Fajr", ur: "فجر", ar: "الفجر", arabic: "الفجر" },
  sunrise: { en: "Sunrise", ur: "طلوعِ آفتاب", ar: "الشروق", arabic: "الشروق" },
  dhuhr: { en: "Dhuhr", ur: "ظہر", ar: "الظهر", arabic: "الظهر" },
  asr: { en: "Asr", ur: "عصر", ar: "العصر", arabic: "العصر" },
  maghrib: { en: "Maghrib", ur: "مغرب", ar: "المغرب", arabic: "المغرب" },
  isha: { en: "Isha", ur: "عشاء", ar: "العشاء", arabic: "العشاء" },
};
