"use client";

export interface ManagerIdentity {
  uid: string;
  displayName: string;
  mosqueId: string;
  status?: string;
  role?: string;
}

export const MANAGER_IDENTITY_KEY = "mcm-manager-identity-v1";
export const MANAGER_IDENTITY_EVENT = "mcm-manager-identity-change";

export function readManagerIdentity(): ManagerIdentity | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MANAGER_IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ManagerIdentity>;
    if (typeof parsed.uid !== "string" || typeof parsed.displayName !== "string") return null;
    return {
      uid: parsed.uid,
      displayName: parsed.displayName,
      mosqueId: typeof parsed.mosqueId === "string" ? parsed.mosqueId : "",
      status: typeof parsed.status === "string" ? parsed.status : undefined,
      role: typeof parsed.role === "string" ? parsed.role : undefined,
    };
  } catch {
    return null;
  }
}

export function rememberManagerIdentity(profile: ManagerIdentity) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MANAGER_IDENTITY_KEY, JSON.stringify(profile));
  window.dispatchEvent(new Event(MANAGER_IDENTITY_EVENT));
}

export function forgetManagerIdentity() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(MANAGER_IDENTITY_KEY);
  window.dispatchEvent(new Event(MANAGER_IDENTITY_EVENT));
}
