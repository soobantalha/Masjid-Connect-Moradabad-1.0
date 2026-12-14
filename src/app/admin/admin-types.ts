import type { Announcement, AuditEntry, DailyPrayers, GlobalEvent, Mosque, MosqueEvent, VisitorProfile, ZimmedarRequest } from "@/lib/types";

export interface AdminNotification { id: string; title: string; target: string; audience: string; status: "draft" | "sent" | "failed"; createdAt: string; delivered?: number }

export type AdminTab = "overview" | "mosques" | "zimmedars" | "team" | "prayers" | "events" | "announcements" | "notifications" | "analytics" | "sheets" | "ads" | "security" | "settings" | "firebase";

export interface AdminPrayerSchedule {
  mosqueId: string;
  date: string;
  timings: DailyPrayers;
  source: "mosque-verified" | "calculated-estimate";
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export interface AdminManager {
  id: string;
  displayName?: string;
  email?: string;
  emailVerified?: boolean;
  mobilePrivate?: string;
  role?: string;
  status?: string;
  mosqueId?: string;
  approvedAt?: string;
  nextVerificationAt?: string;
  updatedAt?: string;
}

export interface AdminState {
  mosques: Mosque[];
  prayerSchedules: Record<string, AdminPrayerSchedule>;
  requests: (ZimmedarRequest & { locality?: string; ownerUid?: string })[];
  managers: AdminManager[];
  mosqueEvents: MosqueEvent[];
  globalEvents: GlobalEvent[];
  announcements: Announcement[];
  notifications: AdminNotification[];
  audit: AuditEntry[];
  visitorProfiles: VisitorProfile[];
  settings: {
    reminderDays: number;
    warningDays: number;
    inactiveDays: number;
    reliabilityWeights: Record<string, number>;
    calculationMethod: string;
    asrMethod: string;
    adsWeb: boolean;
    testAds: boolean;
    autoMaghrib: boolean;
    autoMaghribJamaat: boolean;
    maghribAdjustmentMinutes: number;
  };
}
