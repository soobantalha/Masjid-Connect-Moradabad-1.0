import type { Locale } from "./i18n";

/**
 * Visitor profiles are local-first for offline resilience. A compulsory display
 * name is stored once at entry and written directly to the restricted private
 * Google Sheet through a server-only route. Firestore visitor profiles are
 * never created. No email, phone number, push token or precise location is
 * collected by this flow.
 */
export const VISITOR_PROFILE_KEY = "mcm-visitor-profile-v1";
export const VISITOR_WELCOME_KEY = "mcm-visitor-welcome-v1";

export interface LocalVisitorProfile {
  id: string;
  name: string;
  preferredMosqueId: string | null;
  locale: Locale;
  /** Kept for backward-compatible local data; new entries always sync directly. */
  consentedToSheets: boolean;
  savedAt: string;
  /** True only when the restricted Google Sheet accepted the entry. */
  serverSynced?: boolean;
  /** True when the Google Sheet write needs another attempt. */
  syncPending?: boolean;
  lastSyncedAt?: string;
}

export interface VisitorProfileSyncResult {
  success: boolean;
  sheetsSynced: boolean;
  preferredMosqueName?: string | null;
}

export function readLocalVisitorProfile(): LocalVisitorProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(VISITOR_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalVisitorProfile>;
    if (typeof parsed.id !== "string" || typeof parsed.name !== "string") return null;
    return {
      id: parsed.id,
      name: parsed.name,
      preferredMosqueId: typeof parsed.preferredMosqueId === "string" ? parsed.preferredMosqueId : null,
      locale: parsed.locale === "hi" || parsed.locale === "ur" ? parsed.locale : "en",
      consentedToSheets: parsed.consentedToSheets === true,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
      serverSynced: parsed.serverSynced === true,
      syncPending: parsed.syncPending === true,
      lastSyncedAt: typeof parsed.lastSyncedAt === "string" ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function writeLocalVisitorProfile(profile: LocalVisitorProfile) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VISITOR_PROFILE_KEY, JSON.stringify(profile));
  window.localStorage.setItem(VISITOR_WELCOME_KEY, "done");
}

export function removeLocalVisitorProfile() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(VISITOR_PROFILE_KEY);
  window.localStorage.removeItem(VISITOR_WELCOME_KEY);
}

export function localProfileId(existing?: LocalVisitorProfile | null) {
  if (existing?.id) return existing.id;
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `visitor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

let activeSync: { signature: string; promise: Promise<VisitorProfileSyncResult> } | null = null;
let lastCompletedSync: { signature: string; result: VisitorProfileSyncResult; at: number } | null = null;

function syncSignature(profile: LocalVisitorProfile, preferredMosqueName?: string | null) {
  return JSON.stringify([
    profile.id,
    profile.name.trim(),
    profile.preferredMosqueId ?? "",
    profile.locale,
  ]);
}

export async function syncVisitorProfile(
  profile: LocalVisitorProfile,
  preferredMosqueName?: string | null,
  options: { force?: boolean } = {},
): Promise<VisitorProfileSyncResult> {
  const signature = syncSignature(profile, preferredMosqueName);
  if (!options.force && activeSync?.signature === signature) return activeSync.promise;
  if (
    !options.force
    && lastCompletedSync?.signature === signature
    && Date.now() - lastCompletedSync.at < 5_000
  ) {
    return lastCompletedSync.result;
  }

  const request = (async (): Promise<VisitorProfileSyncResult> => {
    const response = await fetch("/api/visitor-profile", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: profile.id,
        name: profile.name,
        ...(profile.preferredMosqueId ? { preferredMosqueId: profile.preferredMosqueId } : {}),
        ...(preferredMosqueName ? { preferredMosqueName } : {}),
        locale: profile.locale,
        consentToSheets: true,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result.error === "string" ? result.error : "The visitor Google Sheet could not be updated.");
    }
    const syncResult = {
      success: true,
      sheetsSynced: result.sheetsSynced === true,
      preferredMosqueName: typeof result.profile?.preferredMosqueName === "string" ? result.profile.preferredMosqueName : null,
    } satisfies VisitorProfileSyncResult;
    lastCompletedSync = { signature, result: syncResult, at: Date.now() };
    return syncResult;
  })();

  activeSync = { signature, promise: request };
  try {
    return await request;
  } finally {
    if (activeSync?.promise === request) activeSync = null;
  }
}

export async function deleteSyncedVisitorProfile(id: string): Promise<boolean> {
  const response = await fetch("/api/visitor-profile", {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof result.error === "string" ? result.error : "The visitor Google Sheet row could not be removed.");
  }
  return result.sheetsSynced === true;
}