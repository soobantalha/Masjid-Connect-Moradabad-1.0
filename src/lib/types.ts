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
  phone?: string;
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
  locale?: "en" | "hi" | "ur";
  consentToSheets?: boolean;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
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
  locale: "en" | "hi" | "ur";
  theme: "light" | "dark" | "system";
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
  notifications: { prayerChanges: true, events: true, announcements: true, emergency: true },
};

export const PRAYER_LABELS: Record<PrayerName, { en: string; hi: string; ur: string; arabic: string }> = {
  fajr: { en: "Fajr", hi: "फ़ज्र", ur: "فجر", arabic: "الفجر" },
  sunrise: { en: "Sunrise", hi: "सूर्योदय", ur: "طلوعِ آفتاب", arabic: "الشروق" },
  dhuhr: { en: "Dhuhr", hi: "ज़ुहर", ur: "ظہر", arabic: "الظهر" },
  asr: { en: "Asr", hi: "अस्र", ur: "عصر", arabic: "العصر" },
  maghrib: { en: "Maghrib", hi: "मग़रिब", ur: "مغرب", arabic: "المغرب" },
  isha: { en: "Isha", hi: "इशा", ur: "عشاء", arabic: "العشاء" },
};
