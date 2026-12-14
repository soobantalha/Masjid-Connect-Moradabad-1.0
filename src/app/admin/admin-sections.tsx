"use client";

import type { AdminTab } from "./admin-types";
import type { SectionProps } from "./management-sections";
import { OverviewSection } from "./management-sections";
import { MosquesSection } from "./management-sections";
import { ZimmedarsSection } from "./zimmedar-section";
import { PrayerMonitoringSection } from "./prayer-section";
import { AnnouncementsSection, EventsSection, NotificationsSection } from "./engagement-sections";
import { AdsSection, AnalyticsSection, SecuritySection, SettingsSection, SheetsSection } from "./system-sections";
import { TeamSection } from "./team-section";
import { FirebaseSection } from "./firebase-section";

export function AdminSection({ tab, ...props }: SectionProps & { tab: AdminTab }) {
  switch (tab) {
    case "overview": return <OverviewSection {...props} />;
    case "mosques": return <MosquesSection {...props} />;
    case "zimmedars": return <ZimmedarsSection {...props} />;
    case "team": return <TeamSection notify={props.notify} />;
    case "prayers": return <PrayerMonitoringSection {...props} />;
    case "events": return <EventsSection {...props} />;
    case "announcements": return <AnnouncementsSection {...props} />;
    case "notifications": return <NotificationsSection {...props} />;
    case "analytics": return <AnalyticsSection {...props} />;
    case "sheets": return <SheetsSection {...props} />;
    case "ads": return <AdsSection {...props} />;
    case "security": return <SecuritySection {...props} />;
    case "settings": return <SettingsSection {...props} />;
    case "firebase": return <FirebaseSection {...props} />;
  }
}
