"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_PREFERENCES, type VisitorPreferences } from "./types";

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

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setPreferences({ ...DEFAULT_PREFERENCES, ...JSON.parse(saved) });
    } catch {
      // Local preferences are optional; the app remains usable when storage is blocked.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    document.documentElement.lang = preferences.locale;
    document.documentElement.dir = preferences.locale === "ur" ? "rtl" : "ltr";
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
