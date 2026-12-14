"use client";

import { useEffect, useState } from "react";
import { Bell, Check, Globe2, LoaderCircle, Moon, RefreshCw, Save, ShieldCheck, Smartphone, Sparkles, Sun, Trash2, UserRound } from "lucide-react";
import { usePreferences } from "@/lib/preferences";
import { LANGUAGE_OPTIONS, t } from "@/lib/i18n";
import type { Mosque } from "@/lib/types";
import { enableVisitorNotifications } from "@/lib/notifications";
import { isFirebaseConfigured } from "@/lib/firebase";
import { vapidKey } from "@/lib/env";
import { BrandMark } from "@/components/logo";
import { PrivacyNote } from "@/components/notices";
import {
  deleteSyncedVisitorProfile,
  localProfileId,
  readLocalVisitorProfile,
  removeLocalVisitorProfile,
  syncVisitorProfile,
  writeLocalVisitorProfile,
  type LocalVisitorProfile,
} from "@/lib/visitor-profile";
import { cn } from "@/lib/utils";

const languages = LANGUAGE_OPTIONS;

export default function VisitorSettingsClient({ mosques }: { mosques: Mosque[] }) {
  const { preferences, updatePreferences } = usePreferences();
  const [pushBusy, setPushBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [localProfile, setLocalProfile] = useState<LocalVisitorProfile | null>(null);
  const pushConfigured = isFirebaseConfigured && Boolean(vapidKey);

  useEffect(() => {
    const saved = readLocalVisitorProfile();
    if (!saved) return;
    setLocalProfile(saved);
  }, []);

  // Visitor-facing settings show only local profile state. Workbook connection
  // and synchronization health are private integration details for authorised
  // admin/manager surfaces, never part of the public settings UI.
  const profileStatus = !localProfile ? "Name required" : "Saved";

  async function saveProfile() {
    const name = preferences.optionalName?.trim() ?? "";
    if (name.length < 2) {
      setProfileMessage("Enter your name before saving a visitor profile.");
      return;
    }
    setSyncBusy(true);
    setProfileMessage("");
    const previous = readLocalVisitorProfile();
    const profile: LocalVisitorProfile = {
      id: localProfileId(previous),
      name,
      preferredMosqueId: preferences.favouriteMosqueId ?? null,
      locale: preferences.locale,
      consentedToSheets: true,
      savedAt: new Date().toISOString(),
      serverSynced: previous?.serverSynced === true,
      syncPending: true,
      lastSyncedAt: previous?.lastSyncedAt,
    };

    try {
      writeLocalVisitorProfile(profile);
      setLocalProfile(profile);
      const mosqueName = mosques.find((mosque) => mosque.id === profile.preferredMosqueId)?.name;
      const result = await syncVisitorProfile(profile, mosqueName, { force: true });
      const synced: LocalVisitorProfile = {
        ...profile,
        serverSynced: true,
        syncPending: !result.sheetsSynced,
        lastSyncedAt: new Date().toISOString(),
      };
      writeLocalVisitorProfile(synced);
      setLocalProfile(synced);
      setProfileMessage("Your profile and favourite mosque are saved.");
      window.dispatchEvent(new Event("mcm:visitor-profile-saved"));
    } catch (error) {
      const pending: LocalVisitorProfile = { ...profile, serverSynced: false, syncPending: true };
      writeLocalVisitorProfile(pending);
      setLocalProfile(pending);
      setProfileMessage("Your preferences are saved on this device. You can continue using Masjid Connect.");
    } finally {
      setSyncBusy(false);
    }
  }

  async function deleteServerProfile() {
    setSyncBusy(true);
    setProfileMessage("");
    try {
      const saved = readLocalVisitorProfile();
      if (!saved?.id) {
        setProfileMessage("No saved local profile was found in this browser.");
        return;
      }
      await deleteSyncedVisitorProfile(saved.id);
      const nextLocal: LocalVisitorProfile = {
        ...saved,
        consentedToSheets: true,
        serverSynced: false,
        syncPending: false,
        savedAt: new Date().toISOString(),
      };
      writeLocalVisitorProfile(nextLocal);
      setLocalProfile(nextLocal);
      setProfileMessage("Your saved visitor profile was deleted. Your local preferences remain on this device.");
    } catch {
      setProfileMessage("We could not delete your saved profile right now. Your local preferences are safe.");
    } finally {
      setSyncBusy(false);
    }
  }

  async function enablePush() {
    setPushBusy(true);
    setMessage("");
    try {
      await enableVisitorNotifications(preferences.favouriteMosqueId, preferences.locale);
      setMessage("Notifications enabled for this browser and your selected mosque.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to enable notifications.");
    } finally {
      setPushBusy(false);
    }
  }

  function clearLocalData() {
    removeLocalVisitorProfile();
    localStorage.removeItem("mcm-visitor-preferences-v1");
    indexedDB.deleteDatabase("mcm-offline-v1");
    location.reload();
  }

  return <div className="page-shell max-w-5xl pb-6 pt-7 sm:pt-10">
    <div className="flex items-center gap-4"><BrandMark size={56} /><div><p className="eyebrow">On this device</p><h1 className="mt-1 font-display text-[32px] font-bold leading-tight tracking-[-.045em] sm:text-4xl">Settings</h1></div></div>
    <p className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-500">Personalise Masjid Connect without creating an account. Your name and favourite mosque help us make your visit more useful. You remain in control of your saved preferences.</p>

    <div className="mt-7 grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-5">
        <section className="solid-card rounded-[26px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-emerald-950/[.055] text-emerald-800 dark:bg-white/[.06] dark:text-champagne"><UserRound size={20} /></span><h2 className="font-display text-[21px] font-bold tracking-[-.025em]">Profile & favourite</h2></div>
            <span className={cn("rounded-full px-3 py-1.5 text-[12px] font-bold", localProfile ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500")}>{profileStatus}</span>
          </div>
          <label className="mt-6 block"><span className="label">Your name *</span><input className="field" value={preferences.optionalName ?? ""} onChange={(event) => updatePreferences({ optionalName: event.target.value })} maxLength={60} minLength={2} required placeholder="Enter your name" /></label>
          <label className="mt-5 block"><span className="label">Favourite mosque</span><select className="field" value={preferences.favouriteMosqueId ?? ""} onChange={(event) => updatePreferences({ favouriteMosqueId: event.target.value || undefined })}><option value="">No favourite selected</option>{mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name} · {mosque.locality}</option>)}</select></label>
          <div className="mt-5 flex items-start gap-3 rounded-[18px] bg-emerald-950/[.03] p-4 dark:bg-white/[.035]"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-700 dark:text-champagne" /><p className="text-[13px] leading-6 text-slate-500">We do not ask for your email, phone number or precise location. See the Privacy Policy for exactly what is saved and how to remove it.</p></div>
          <button onClick={saveProfile} disabled={syncBusy} className="primary-button mt-5 w-full">{syncBusy ? <LoaderCircle size={18} className="animate-spin" /> : <Save size={18} />}Save profile</button>
          {profileMessage && <p className="mt-3 rounded-[15px] bg-emerald-950/[.035] p-3.5 text-[13px] leading-6 text-slate-500 dark:bg-white/5">{profileMessage}</p>}
          {localProfile && <button onClick={deleteServerProfile} disabled={syncBusy} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-center text-[13px] font-semibold text-slate-400 underline decoration-slate-300 underline-offset-4 hover:text-rose-600"><RefreshCw size={14} />Delete my saved visitor profile</button>}
        </section>

        <section className="solid-card rounded-[26px] p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-emerald-950/[.055] text-emerald-800 dark:bg-white/[.06] dark:text-champagne"><Globe2 size={20} /></span><h2 className="font-display text-[21px] font-bold tracking-[-.025em]">Language & appearance</h2></div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">{languages.map((language) => <button key={language.id} onClick={() => updatePreferences({ locale: language.id })} className={cn("relative min-h-[74px] rounded-[18px] border px-4 py-3 text-left transition", preferences.locale === language.id ? "border-champagne bg-champagne/12" : "bg-white/45 dark:bg-white/[.025]")}><span className="block text-[16px] font-bold">{language.label}</span><span className="mt-0.5 block text-[12px] text-slate-500">{language.native}</span>{preferences.locale === language.id && <Check size={17} className="absolute right-3 top-3 text-champagne-dark" />}</button>)}</div>
          <div className="mt-5 grid grid-cols-2 gap-2.5"><button onClick={() => updatePreferences({ textScale: "normal" })} className={cn("min-h-[64px] rounded-[18px] border px-4 py-3 text-left", preferences.textScale === "normal" ? "border-champagne bg-champagne/12" : "bg-white/45 dark:bg-white/[.025]")}><span className="block text-[15px] font-bold">Standard text</span><span className="mt-0.5 block text-[12px] text-slate-500">Comfortable default</span></button><button onClick={() => updatePreferences({ textScale: "large" })} className={cn("min-h-[64px] rounded-[18px] border px-4 py-3 text-left", preferences.textScale === "large" ? "border-champagne bg-champagne/12" : "bg-white/45 dark:bg-white/[.025]")}><span className="block text-[17px] font-bold">Large text</span><span className="mt-0.5 block text-[12px] text-slate-500">Easier to read</span></button></div>
          <div className="mt-4 grid grid-cols-3 gap-2.5">{(["light", "dark", "system"] as const).map((theme) => <button key={theme} onClick={() => updatePreferences({ theme })} className={cn("flex min-h-[52px] items-center justify-center gap-2 rounded-[16px] border px-2 text-[14px] font-semibold capitalize", preferences.theme === theme ? "border-emerald-950 bg-emerald-950 text-white dark:border-champagne dark:bg-champagne dark:text-emerald-950" : "text-slate-500")}>{theme === "dark" ? <Moon size={16} /> : theme === "light" ? <Sun size={16} /> : <Smartphone size={16} />}{theme}</button>)}</div>
        </section>

        <section id="guided-demo" className="solid-card scroll-mt-24 rounded-[26px] p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-champagne/15 text-champagne-dark dark:text-champagne"><Sparkles size={20} /></span><h2 className="font-display text-[21px] font-bold tracking-[-.025em]">Guided demos</h2></div>
          <p className="mt-4 text-[14px] leading-6 text-slate-500">Replay the visitor and Mosque Manager walkthrough whenever you need it. The tour appears automatically once after your first welcome.</p>
          <button type="button" onClick={() => window.dispatchEvent(new Event("mcm:open-demo"))} className="primary-button mt-5 w-full">Open guided demo<Sparkles size={16} /></button>
        </section>

        <section className="solid-card rounded-[26px] p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-emerald-950/[.055] text-emerald-800 dark:bg-white/[.06] dark:text-champagne"><Bell size={20} /></span><h2 className="font-display text-[21px] font-bold tracking-[-.025em]">Notifications</h2></div>
          <div className="mt-4 divide-y">{([{ key: "prayerChanges", label: "Prayer timing changes", text: "When your favourite mosque publishes a meaningful update." }, { key: "events", label: "Events & reminders", text: "Mosque programmes and city-wide community events." }, { key: "announcements", label: "Mosque announcements", text: "General updates from your selected mosque." }, { key: "emergency", label: "Emergency announcements", text: "Urgent information explicitly marked by an authorised publisher." }] as const).map((item) => <div key={item.key} className="flex items-center justify-between gap-4 py-4"><div className="min-w-0"><p className="text-[15px] font-semibold">{item.label}</p><p className="mt-1 text-[13px] leading-5 text-slate-500">{item.text}</p></div><button role="switch" aria-label={item.label} aria-checked={preferences.notifications[item.key]} onClick={() => updatePreferences({ notifications: { ...preferences.notifications, [item.key]: !preferences.notifications[item.key] } })} className="relative h-11 w-[64px] shrink-0"><span className={cn("absolute inset-x-0 top-1.5 mx-auto h-8 w-[54px] rounded-full transition", preferences.notifications[item.key] ? "bg-emerald-700" : "bg-slate-300 dark:bg-white/20")} /><span className={cn("absolute top-[10px] h-6 w-6 rounded-full bg-white shadow transition-all", preferences.notifications[item.key] ? "left-[31px]" : "left-[9px]")} /></button></div>)}</div>
          <button onClick={enablePush} disabled={pushBusy || !pushConfigured} className="primary-button mt-5 w-full">{pushBusy ? <LoaderCircle size={18} className="animate-spin" /> : <Smartphone size={18} />}{pushConfigured ? "Enable browser push" : "Browser push is not configured yet"}</button>
          {!pushConfigured && <p className="mt-3 text-[13px] leading-6 text-slate-500">Prayer times, events and announcements remain available in the app. Push delivery can be enabled after the deployment adds its public VAPID key.</p>}
          {message && <p className="mt-3 rounded-[15px] bg-emerald-950/[.035] p-3.5 text-[13px] leading-6 text-slate-500 dark:bg-white/5">{message}</p>}
        </section>
      </div>

      <aside className="space-y-5"><PrivacyNote /><div className="solid-card rounded-[24px] p-5"><span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-champagne/15 text-champagne-dark"><ShieldCheck size={21} /></span><h3 className="mt-4 font-display text-[20px] font-bold">Your data controls</h3><p className="mt-2 text-[14px] leading-6 text-slate-500">Clear saved preferences, favourites and the local daily-prayer cache at any time. Delete your saved visitor profile first if you also want that copy removed.</p><button onClick={clearLocalData} className="secondary-button mt-4 w-full !text-[14px]"><Trash2 size={16} />Clear local preferences</button></div></aside>
    </div>
  </div>;
}
