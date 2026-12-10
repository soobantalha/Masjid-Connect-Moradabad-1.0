"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, BadgeCheck, Check, LoaderCircle, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { usePreferences } from "@/lib/preferences";
import {
  localProfileId,
  readLocalVisitorProfile,
  syncVisitorProfile,
  writeLocalVisitorProfile,
  VISITOR_PROFILE_KEY,
  VISITOR_WELCOME_KEY,
  type LocalVisitorProfile,
} from "@/lib/visitor-profile";
import { readManagerIdentity } from "@/lib/manager-identity";

export { VISITOR_PROFILE_KEY, VISITOR_WELCOME_KEY } from "@/lib/visitor-profile";

type MosqueOption = { id: string; name: string; locality: string };

function isPrivateWorkspace(pathname: string) {
  return pathname.startsWith("/admin")
    || pathname.startsWith("/manager")
    || pathname.startsWith("/zimmedar");
}

export function VisitorWelcome() {
  const pathname = usePathname();
  const { preferences, updatePreferences, ready } = usePreferences();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mosqueId, setMosqueId] = useState("");
  const [mosques, setMosques] = useState<MosqueOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    if (!ready || isPrivateWorkspace(pathname)) return;
    // A verified manager has already supplied their name during account
    // registration. Never ask them for it again when they browse publicly.
    if (readManagerIdentity()) {
      setOpen(false);
      return;
    }
    const existing = readLocalVisitorProfile();
    if (existing?.name.trim() && existing.name.trim().length >= 2) {
      setOpen(false);
      return;
    }
    setName(preferences.optionalName ?? "");
    setMosqueId(preferences.favouriteMosqueId ?? "");
    setOpen(true);
  }, [pathname, preferences.favouriteMosqueId, preferences.optionalName, ready]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/public/mosques", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (active && Array.isArray(result.mosques)) setMosques(result.mosques);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [open]);

  function rememberLocal(profileId: string): LocalVisitorProfile {
    const previous = readLocalVisitorProfile();
    const profile: LocalVisitorProfile = {
      id: profileId,
      name: name.trim(),
      preferredMosqueId: mosqueId || null,
      locale: preferences.locale,
      consentedToSheets: true,
      savedAt: new Date().toISOString(),
      serverSynced: previous?.serverSynced === true,
      syncPending: true,
      lastSyncedAt: previous?.lastSyncedAt,
    };
    writeLocalVisitorProfile(profile);
    updatePreferences({
      optionalName: name.trim(),
      ...(mosqueId ? { favouriteMosqueId: mosqueId } : {}),
    });
    return profile;
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Please enter your name to continue. No account or password is needed.");
      return;
    }
    setBusy(true);
    setError("");
    const profileId = localProfileId(readLocalVisitorProfile());
    const local = rememberLocal(profileId);
    const mosqueName = mosques.find((mosque) => mosque.id === mosqueId)?.name;
    try {
      const result = await syncVisitorProfile(local, mosqueName);
      const synced: LocalVisitorProfile = {
        ...local,
        serverSynced: true,
        syncPending: !result.sheetsSynced,
        lastSyncedAt: new Date().toISOString(),
      };
      writeLocalVisitorProfile(synced);
      setSavedMessage(result.sheetsSynced
        ? "Your name and favourite mosque are saved in the restricted Google Sheet."
        : "Your name is saved on this device. The Google Sheet sync will retry when the connection is available.");
    } catch (cause) {
      writeLocalVisitorProfile({ ...local, serverSynced: false, syncPending: true });
      setSavedMessage("Your name is saved on this device. The Google Sheet could not be reached right now; you can retry from Settings.");
      setError(cause instanceof Error ? cause.message : "Google Sheets sync failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-emerald-950/55 p-3 backdrop-blur-md sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="visitor-welcome-title">
    <div className="w-full max-w-xl overflow-hidden rounded-[32px] border border-white/60 bg-white shadow-2xl dark:border-white/10 dark:bg-[#103229]">
      <div className="relative overflow-hidden bg-emerald-950 px-6 py-7 text-white sm:px-8">
        <div className="geo-pattern absolute inset-0 opacity-70" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-champagne text-emerald-950"><Sparkles size={21} /></span></div>
          <p className="mt-5 text-[10px] font-bold uppercase tracking-[.22em] text-champagne">Assalamu alaikum</p>
          <h2 id="visitor-welcome-title" className="mt-2 font-display text-3xl font-bold tracking-[-.045em]">Welcome to Masjid Connect.</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-white/60">Please tell us your name so we can personalise your visit. No account, password or full registration is needed.</p>
        </div>
      </div>
      <div className="p-6 sm:p-8">
        {savedMessage ? <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800"><BadgeCheck size={27} /></span>
          <h3 className="mt-5 font-display text-2xl font-bold">Welcome, {name.trim()}.</h3>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">{savedMessage}</p>
          {error && <p className="mt-3 text-xs text-amber-700">{error}</p>}
          <button onClick={() => setOpen(false)} className="primary-button mt-6">Continue<ArrowRight size={16} /></button>
        </div> : <form onSubmit={save}>
          <label><span className="label">Your name *</span><input value={name} onChange={(event) => { setName(event.target.value); setError(""); }} className="field" minLength={2} maxLength={80} autoComplete="name" placeholder="e.g. Ahmed Khan" required autoFocus /></label>
          <label className="mt-5 block"><span className="label">Favourite mosque <span className="font-normal text-slate-400">(optional)</span></span><span className="relative block"><MapPin className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><select value={mosqueId} onChange={(event) => setMosqueId(event.target.value)} className="field !pl-11"><option value="">Choose a verified mosque</option>{mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name} · {mosque.locality}</option>)}</select></span></label>
          <div className="mt-5 flex items-start gap-3 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-700 dark:text-champagne" /><p className="text-[11px] leading-5 text-slate-500">Your name and favourite mosque are stored in our restricted Google Sheet for visitor reporting. They are never published on mosque pages. We do not collect your email, phone number or precise location.</p></div>
          {error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs leading-5 text-rose-700">{error}</p>}
          <div className="mt-6 flex justify-end"><button disabled={busy} className="primary-button w-full sm:w-auto">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}Save & continue<ArrowRight size={16} /></button></div>
          <p className="mt-4 text-center text-[10px] leading-4 text-slate-400">You can change your name or favourite mosque later in Settings.</p>
        </form>}
      </div>
    </div>
  </div>;
}
