import type { AuditEntry, GlobalEvent, Mosque, MosqueEvent, ZimmedarRequest } from "@/lib/types";
import type { AdminNotification } from "./demo-data";
import { DEMO_ANNOUNCEMENTS } from "@/lib/data";

export type AdminTab = "overview" | "mosques" | "zimmedars" | "prayers" | "events" | "notifications" | "analytics" | "sheets" | "ads" | "security" | "settings";

export interface AdminState {
  mosques: Mosque[];
  requests: (ZimmedarRequest & { locality?: string; ownerUid?: string })[];
  mosqueEvents: MosqueEvent[];
  globalEvents: GlobalEvent[];
  announcements: typeof DEMO_ANNOUNCEMENTS;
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
