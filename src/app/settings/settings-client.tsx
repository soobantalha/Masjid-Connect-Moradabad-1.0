"use client";

import { useEffect, useState } from "react";
import { Bell, Check, CloudUpload, Globe2, LoaderCircle, Moon, RefreshCw, ShieldCheck, Smartphone, Trash2, UserRound } from "lucide-react";
import { usePreferences } from "@/lib/preferences";
import type { Locale } from "@/lib/i18n";
import type { Mosque } from "@/lib/types";
import { enableVisitorNotifications } from "@/lib/notifications";
import { isFirebaseConfigured } from "@/lib/firebase";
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

export default function VisitorSettingsClient({ mosques }: { mosques: Mosque[] }) {
  const { preferences, updatePreferences } = usePreferences();
  const [pushBusy, setPushBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [shareProfile, setShareProfile] = useState(false);
  const [message, setMessage] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [localProfile, setLocalProfile] = useState<LocalVisitorProfile | null>(null);

  useEffect(() => {
    const saved = readLocalVisitorProfile();
    if (!saved) return;
    setLocalProfile(saved);
    setShareProfile(saved.consentedToSheets);
  }, []);

  const syncStatus = !localProfile
    ? "Not saved"
    : localProfile.consentedToSheets
      ? localProfile.syncPending
        ? "Saved locally · sync pending"
        : "Saved locally · private sheet synced"
      : "On this device only";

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
      consentedToSheets: shareProfile,
      savedAt: new Date().toISOString(),
      serverSynced: shareProfile && previous?.serverSynced === true,
      syncPending: shareProfile,
      lastSyncedAt: previous?.lastSyncedAt,
    };

    try {
      // The local copy is written before any network request. Browsing never
      // depends on this save or on the optional server/Sheets integration.
      writeLocalVisitorProfile(profile);
      setLocalProfile(profile);
      setHasLocalState(profile);

      if (!shareProfile) {
        if (previous?.consentedToSheets || previous?.serverSynced) {
          try {
            await deleteSyncedVisitorProfile(profile.id);
            setProfileMessage("Saved only on this device. The optional server copy and its private sheet row were removed.");
          } catch {
            setProfileMessage("Saved only on this device. The old server copy could not be reached; use “Remove optional server copy” to retry.");
          }
        } else {
          setProfileMessage("Profile saved only on this device. Nothing was sent to the server.");
        }
        return;
      }

      const result = await syncVisitorProfile(profile);
      const synced: LocalVisitorProfile = {
        ...profile,
        serverSynced: true,
        syncPending: !result.sheetsSynced,
        lastSyncedAt: new Date().toISOString(),
      };
      writeLocalVisitorProfile(synced);
      setLocalProfile(synced);
      setProfileMessage(result.sheetsSynced
        ? "Saved locally and synced to the separate private visitor sheet."
        : "Saved locally and in the private admin records. The visitor sheet will retry on your next explicit sync.");
    } catch (error) {
      const pending: LocalVisitorProfile = {
        ...profile,
        serverSynced: false,
        syncPending: true,
      };
      writeLocalVisitorProfile(pending);
      setLocalProfile(pending);
      setProfileMessage(error instanceof Error
        ? `${error.message} Your local profile is safe; retry whenever you are online.`
        : "Server sync failed. Your local profile is safe; retry whenever you are online.");
    } finally {
      setSyncBusy(false);
    }
  }

  function setHasLocalState(profile: LocalVisitorProfile | null) {
    setLocalProfile(profile);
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
        consentedToSheets: false,
        serverSynced: false,
        syncPending: false,
        savedAt: new Date().toISOString(),
      };
      writeLocalVisitorProfile(nextLocal);
      setLocalProfile(nextLocal);
      setShareProfile(false);
      setProfileMessage("The optional server copy was removed, including its private sheet row when synchronization succeeded. Your local preferences remain on this device.");
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : "The private server profile could not be removed.");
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

  return <div className="page-shell max-w-4xl py-10 sm:py-14">
    <div className="flex items-center gap-4"><BrandMark size={54} /><div><p className="eyebrow">On this device</p><h1 className="mt-1 font-display text-3xl font-bold tracking-[-.04em] sm:text-4xl">Visitor preferences</h1></div></div>
    <p className="mt-5 text-sm leading-7 text-slate-500">Personalise Masjid Connect without creating an account. These settings stay in this browser unless you enable private admin reporting or push notifications.</p>

    <div className="mt-8 grid gap-6 md:grid-cols-[1fr_300px]"><div className="space-y-5">
      <section className="solid-card rounded-[26px] p-6">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><UserRound size={17} className="text-champagne-dark" /><h2 className="font-display font-bold">Profile & favourite</h2></div><span className={cn("rounded-full px-3 py-1 text-[9px] font-bold", localProfile?.syncPending ? "bg-amber-100 text-amber-800" : localProfile?.consentedToSheets ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500")}>{syncStatus}</span></div>
        <label className="mt-5 block"><span className="label">Optional display name</span><input className="field" value={preferences.optionalName ?? ""} onChange={(event) => updatePreferences({ optionalName: event.target.value })} maxLength={60} placeholder="Not required" /></label>
        <label className="mt-4 block"><span className="label">Favourite mosque</span><select className="field" value={preferences.favouriteMosqueId ?? ""} onChange={(event) => updatePreferences({ favouriteMosqueId: event.target.value || undefined })}><option value="">No favourite selected</option>{mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name} · {mosque.locality}</option>)}</select></label>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><input type="checkbox" checked={shareProfile} onChange={(event) => setShareProfile(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-800" /><span><span className="block text-xs font-bold">Private admin reporting</span><span className="mt-1 block text-[11px] leading-5 text-slate-500">Optional: also save my name and preferred mosque in the private admin records and the separate visitor sheet. Turn this off and save to remove the optional server copy. No email, phone or precise location is collected.</span></span></label>
        <button onClick={saveProfile} disabled={syncBusy} className="primary-button mt-4 w-full">{syncBusy ? <LoaderCircle size={16} className="animate-spin" /> : shareProfile ? <CloudUpload size={16} /> : <Check size={16} />}{shareProfile ? (localProfile?.syncPending ? "Retry private sync" : "Save & sync private profile") : "Save on this device only"}</button>
        {profileMessage && <p className="mt-3 rounded-xl bg-emerald-950/[.03] p-3 text-xs leading-5 text-slate-500 dark:bg-white/5">{profileMessage}</p>}
        {localProfile && <button onClick={deleteServerProfile} disabled={syncBusy} className="mt-3 flex w-full items-center justify-center gap-1.5 text-center text-[11px] font-semibold text-slate-400 underline decoration-slate-300 underline-offset-4 hover:text-rose-600"><RefreshCw size={11} />Remove any optional server copy</button>}
      </section>

      <section className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-2"><Globe2 size={17} className="text-champagne-dark" /><h2 className="font-display font-bold">Language & appearance</h2></div><div className="mt-5 grid grid-cols-3 gap-2">{([{ id: "en", label: "English" }, { id: "hi", label: "हिन्दी" }, { id: "ur", label: "اردو" }] as { id: Locale; label: string }[]).map((language) => <button key={language.id} onClick={() => updatePreferences({ locale: language.id })} className={cn("rounded-2xl border px-3 py-3 text-sm font-semibold", preferences.locale === language.id ? "border-champagne bg-champagne/15 text-emerald-950 dark:text-champagne" : "text-slate-500")}>{language.label}</button>)}</div><div className="mt-4 grid grid-cols-3 gap-2">{(["light", "dark", "system"] as const).map((theme) => <button key={theme} onClick={() => updatePreferences({ theme })} className={cn("flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-semibold capitalize", preferences.theme === theme ? "border-emerald-950 bg-emerald-950 text-white dark:border-champagne dark:bg-champagne dark:text-emerald-950" : "text-slate-500")}>{theme === "dark" && <Moon size={12} />}{theme}</button>)}</div></section>

      <section className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-2"><Bell size={17} className="text-champagne-dark" /><h2 className="font-display font-bold">Notification categories</h2></div><div className="mt-4 divide-y">{([{ key: "prayerChanges", label: "Prayer timing changes", text: "When your favourite mosque publishes a meaningful update." }, { key: "events", label: "Events & reminders", text: "Mosque programmes and city-wide community events." }, { key: "announcements", label: "Mosque announcements", text: "General updates from your selected mosque." }, { key: "emergency", label: "Emergency announcements", text: "Urgent information explicitly marked by an authorised publisher." }] as const).map((item) => <div key={item.key} className="flex items-center justify-between gap-4 py-4"><div><p className="text-xs font-bold">{item.label}</p><p className="mt-1 text-[10px] leading-4 text-slate-400">{item.text}</p></div><button role="switch" aria-label={item.label} aria-checked={preferences.notifications[item.key]} onClick={() => updatePreferences({ notifications: { ...preferences.notifications, [item.key]: !preferences.notifications[item.key] } })} className={cn("relative h-7 w-12 shrink-0 rounded-full transition", preferences.notifications[item.key] ? "bg-emerald-800" : "bg-slate-300")}><span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white transition", preferences.notifications[item.key] ? "left-6" : "left-1")} /></button></div>)}</div><button onClick={enablePush} disabled={pushBusy || !isFirebaseConfigured} className="primary-button mt-5 w-full">{pushBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Smartphone size={16} />}{isFirebaseConfigured ? "Enable browser push" : "Push unavailable until Firebase is configured"}</button>{message && <p className="mt-3 rounded-xl bg-emerald-950/[.03] p-3 text-xs leading-5 text-slate-500 dark:bg-white/5">{message}</p>}</section>
    </div>

    <aside className="space-y-5"><PrivacyNote /><div className="solid-card rounded-[26px] p-5"><ShieldCheck size={19} className="text-champagne-dark" /><h3 className="mt-3 font-display font-bold">Your data controls</h3><p className="mt-2 text-xs leading-6 text-slate-500">You can clear saved preferences, favourites and the local timetable cache at any time. This does not remove an opted-in server copy; use the server-copy control first if needed.</p><button onClick={clearLocalData} className="secondary-button mt-4 w-full !min-h-10 !text-xs"><Trash2 size={14} />Clear local preferences</button></div></aside>
    </div>
  </div>;
}