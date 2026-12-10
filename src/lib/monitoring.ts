/** Shared, truthful prayer-update freshness helpers for admin surfaces. */
export function timestampMillis(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === "object" && value && "toDate" in value) {
    const date = (value as { toDate?: () => Date }).toDate?.();
    if (date instanceof Date && Number.isFinite(date.getTime())) return date.getTime();
  }
  return null;
}

export function daysSince(value: unknown, now = Date.now()): number | null {
  const timestamp = timestampMillis(value);
  if (timestamp == null) return null;
  return Math.max(0, Math.floor((now - timestamp) / 86_400_000));
}

export function freshnessLabel(days: number | null) {
  if (days == null) return "Not recorded";
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

export function freshnessStatus(
  days: number | null,
  settings: { reminderDays: number; warningDays: number; inactiveDays: number },
) {
  if (days == null || days >= settings.inactiveDays) {
    return { label: "Inactive", color: "bg-rose-500", pill: "bg-rose-100 text-rose-700" };
  }
  if (days >= settings.warningDays) {
    return { label: "Needs attention", color: "bg-orange-500", pill: "bg-orange-100 text-orange-700" };
  }
  if (days >= settings.reminderDays) {
    return { label: "Pending", color: "bg-amber-400", pill: "bg-amber-100 text-amber-800" };
  }
  return { label: "Updated", color: "bg-emerald-500", pill: "bg-emerald-100 text-emerald-800" };
}
