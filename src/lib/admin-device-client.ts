"use client";

const ADMIN_DEVICE_KEY = "mcm-admin-device-v1";

/** Stable browser/device identifier used only for Super Admin device checks. */
export function adminDeviceId() {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(ADMIN_DEVICE_KEY);
    if (existing && existing.length >= 16) return existing;
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `device-${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(ADMIN_DEVICE_KEY, id);
    return id;
  } catch {
    return `session-${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  }
}
