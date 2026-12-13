"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEFAULT_PREFERENCES, type VisitorPreferences } from "./types";
import { isLocale, RTL_LOCALES } from "./i18n";
import {
  localProfileId,
  readLocalVisitorProfile,
  syncVisitorProfile,
  writeLocalVisitorProfile,
} from "./visitor-profile";

const STORAGE_KEY = "mcm-visitor-preferences-v1";

interface PreferencesContextValue {
  preferences: VisitorPreferences;
  updatePreferences: (patch: Partial<VisitorPreferences>) => void;
  toggleFavourite: (mosqueId: string) => void;
  ready: boolean;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<VisitorPreferences>(DEFAULT_PREFERENCES);
  const [ready, setReady] = useState(false);
  const lastVisitorSync = useRef("");

  useEffect(() => {
    let restored = DEFAULT_PREFERENCES;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<VisitorPreferences>;
        restored = {
          ...DEFAULT_PREFERENCES,
          ...parsed,
          // Older builds offered Hindi and Urdu. Migrate those saved choices
          // safely instead of leaving an unsupported locale in the UI.
          locale: isLocale(parsed.locale) ? parsed.locale : "en",
          theme: parsed.theme === "light" || parsed.theme === "dark" || parsed.theme === "system" ? parsed.theme : "system",
          textScale: parsed.textScale === "large" ? "large" : "normal",
        };
      }
    } catch {
      // Local preferences are optional; the app remains usable when storage is blocked.
    }
    const visitor = readLocalVisitorProfile();
    if (visitor?.name) {
      restored = {
        ...restored,
        optionalName: visitor.name,
        ...(visitor.preferredMosqueId ? { favouriteMosqueId: visitor.preferredMosqueId } : {}),
      };
    }
    setPreferences(restored);
    setReady(true);
  }, []);

  // Name and favourite-mosque changes are Sheets-first. Firestore is never
  // used for visitor profiles; localStorage remains the offline fallback.
  useEffect(() => {
    if (!ready) return;
    const local = readLocalVisitorProfile();
    const name = preferences.optionalName?.trim() || local?.name?.trim() || "";
    if (name.length < 2) return;
    const id = localProfileId(local);
    const favouriteMosqueId = preferences.favouriteMosqueId ?? "";
    const signature = JSON.stringify([id, name, favouriteMosqueId, preferences.locale]);
    if (signature === lastVisitorSync.current) return;
    const unchanged = local
      && local.name === name
      && (local.preferredMosqueId ?? "") === favouriteMosqueId
      && local.locale === preferences.locale
      && local.syncPending !== true;
    if (unchanged) {
      lastVisitorSync.current = signature;
      return;
    }
    const timer = window.setTimeout(() => {
      const profile = {
        id,
        name,
        preferredMosqueId: favouriteMosqueId || null,
        locale: preferences.locale,
        consentedToSheets: true,
        savedAt: new Date().toISOString(),
        serverSynced: local?.serverSynced === true,
        syncPending: true,
        lastSyncedAt: local?.lastSyncedAt,
      };
      writeLocalVisitorProfile(profile);
      void syncVisitorProfile(profile)
        .then((result) => {
          writeLocalVisitorProfile({
            ...profile,
            serverSynced: true,
            syncPending: !result.sheetsSynced,
            lastSyncedAt: new Date().toISOString(),
          });
        })
        .catch(() => {
          writeLocalVisitorProfile({ ...profile, serverSynced: false, syncPending: true });
        })
        .finally(() => {
          lastVisitorSync.current = signature;
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [preferences.favouriteMosqueId, preferences.locale, preferences.optionalName, ready]);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    document.documentElement.lang = preferences.locale;
    document.documentElement.dir = RTL_LOCALES.includes(preferences.locale) ? "rtl" : "ltr";
    document.documentElement.dataset.textScale = preferences.textScale;
    const dark = preferences.theme === "dark" || (preferences.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  }, [preferences, ready]);

  const value = useMemo<PreferencesContextValue>(() => ({
    preferences,
    ready,
    updatePreferences: (patch) => setPreferences((current) => ({ ...current, ...patch })),
    toggleFavourite: (mosqueId) => setPreferences((current) => ({
      ...current,
      favouriteMosqueId: current.favouriteMosqueId === mosqueId ? undefined : mosqueId,
    })),
  }), [preferences, ready]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("usePreferences must be used within PreferencesProvider");
  return context;
}

export function useStoredJson<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setValue(JSON.parse(saved));
    } catch { /* optional local cache */ }
  }, [key]);
  const update = (next: T) => {
    setValue(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return [value, update] as const;
}
