export const ADMIN_PERMISSION_DEFINITIONS = [
  { id: "verify_mosques", label: "Verify mosque managers", description: "Review applications, request evidence and approve or suspend mosque access." },
  { id: "manage_mosques", label: "Manage mosque records", description: "Create and edit public mosque profiles and verification status." },
  { id: "manage_content", label: "Publish content", description: "Publish announcements and city or mosque events." },
  { id: "manage_prayers", label: "Manage prayer schedules", description: "Correct and restore mosque-published prayer times." },
  { id: "manage_notifications", label: "Send notifications", description: "Send city or mosque notifications through configured delivery." },
  { id: "view_reports", label: "View reports & analytics", description: "Read operational reports, visitor aggregates and sync history." },
  { id: "manage_sheets", label: "Manage Google Sheets", description: "Run synchronization and manage reporting destinations." },
  { id: "manage_settings", label: "Manage global settings", description: "Change calculation, reminder, advertising and platform settings." },
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSION_DEFINITIONS)[number]["id"];
export type AdminRole = "super_admin" | "verifier" | "editor" | "analyst" | "custom";

export const ADMIN_ROLE_PRESETS: Record<Exclude<AdminRole, "super_admin">, AdminPermission[]> = {
  verifier: ["verify_mosques", "view_reports"],
  editor: ["manage_mosques", "manage_content", "manage_prayers", "view_reports"],
  analyst: ["view_reports"],
  custom: [],
};

const permissionIds = new Set<string>(ADMIN_PERMISSION_DEFINITIONS.map((item) => item.id));

export function normalizeAdminPermissions(value: unknown): AdminPermission[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is AdminPermission => typeof item === "string" && permissionIds.has(item)))];
}

export function canAdmin(permissions: readonly string[], permission: AdminPermission, isSuperAdmin = false) {
  return isSuperAdmin || permissions.includes(permission);
}

export function adminRoleLabel(role: string) {
  if (role === "super_admin") return "Super Admin";
  if (role === "verifier") return "Mosque Verifier";
  if (role === "editor") return "Content Editor";
  if (role === "analyst") return "Report Analyst";
  return "Custom Access";
}