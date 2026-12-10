import type { Announcement, AuditEntry, GlobalEvent, Mosque, MosqueEvent, ZimmedarRequest } from "@/lib/types";

export interface AdminNotification { id: string; title: string; target: string; audience: string; status: "draft" | "sent" | "failed"; createdAt: string; delivered?: number }

export type AdminTab = "overview" | "mosques" | "zimmedars" | "prayers" | "events" | "announcements" | "notifications" | "analytics" | "sheets" | "ads" | "security" | "settings";

export interface AdminState {
  mosques: Mosque[];
  requests: (ZimmedarRequest & { locality?: string; ownerUid?: string })[];
  mosqueEvents: MosqueEvent[];
  globalEvents: GlobalEvent[];
  announcements: Announcement[];
  notifications: AdminNotification[];
  audit: AuditEntry[];
  settings: {
    reminderDays: number;
    warningDays: number;
    inactiveDays: number;
    reliabilityWeights: Record<string, number>;
    calculationMethod: string;
    asrMethod: string;
    adsWeb: boolean;
    testAds: boolean;
  };
}
