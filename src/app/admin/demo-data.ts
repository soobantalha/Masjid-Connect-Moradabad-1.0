import type { AuditEntry, ZimmedarRequest } from "@/lib/types";

export const DEMO_REQUESTS: (ZimmedarRequest & { locality: string; ownerUid: string })[] = [
  { id: "request-demo-1", ownerUid: "demo-user-1", fullName: "Mohammad Ahsan", email: "ahsan@example.org", emailVerified: true, authProvider: "password", mobilePrivate: "+91 98•••••210", mosqueName: "Masjid-e-Rahmat", mosqueAddress: "Rahmat Nagar, near water tank, Moradabad", locality: "Mughalpura", position: "Committee Secretary", mosqueOfficialPhone: "+91 97•••••441", status: "pending", createdAt: "2026-12-09T08:30:00+05:30" },
  { id: "request-demo-2", ownerUid: "demo-user-2", fullName: "Abdul Kareem", email: "kareem@example.org", emailVerified: true, authProvider: "google.com", mobilePrivate: "+91 96•••••812", mosqueName: "Masjid Noorani", mosqueAddress: "Noorani Colony, Main Road, Moradabad", locality: "Galshaheed", position: "President", status: "pending", createdAt: "2026-12-08T16:20:00+05:30" },
  { id: "request-demo-3", ownerUid: "demo-user-3", fullName: "Faisal Ahmad", email: "faisal@example.org", emailVerified: true, authProvider: "password", mobilePrivate: "+91 99•••••106", mosqueName: "Jamia Masjid", mosqueAddress: "Old City, Moradabad", locality: "Katghar", position: "Mutawalli", status: "evidence-requested", createdAt: "2026-12-06T11:05:00+05:30" },
];

export const DEMO_AUDIT: AuditEntry[] = [
  { id: "audit-1", actorId: "super-admin", action: "prayer_times.updated", targetType: "mosque", targetId: "mcm-demo-quba", oldValues: { fajrJamaat: "05:50" }, newValues: { fajrJamaat: "06:00" }, createdAt: "2026-12-09T05:12:00+05:30" },
  { id: "audit-2", actorId: "super-admin", action: "zimmedar.approved", targetType: "zimmedar_request", targetId: "request-demo-0", createdAt: "2026-12-08T14:42:00+05:30" },
  { id: "audit-3", actorId: "super-admin", action: "global_event.published", targetType: "global_event", targetId: "global-demo-1", createdAt: "2026-12-08T10:18:00+05:30" },
  { id: "audit-4", actorId: "system", action: "reliability.reminder_created", targetType: "mosque", targetId: "mcm-demo-noor", createdAt: "2026-12-07T09:00:00+05:30" },
];

export interface AdminNotification { id: string; title: string; target: string; audience: string; status: "draft" | "sent" | "failed"; createdAt: string; delivered?: number }
export const DEMO_NOTIFICATIONS: AdminNotification[] = [
  { id: "notification-1", title: "Maghrib Jamaat updated", target: "Masjid Quba", audience: "Mosque subscribers", status: "sent", createdAt: "2026-12-09T06:00:00+05:30", delivered: 0 },
  { id: "notification-2", title: "Community Learning Circle", target: "Moradabad", audience: "City-wide", status: "draft", createdAt: "2026-12-08T18:00:00+05:30" },
];
