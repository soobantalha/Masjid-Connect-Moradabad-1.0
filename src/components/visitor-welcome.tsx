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
import { BrandMark } from "./logo";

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
    // Keep the confirmation visible while the local profile is being saved
    // and the server result is resolved; the profile effect also reacts to
    // the name/preferences update and must not close this dialog mid-save.
    if (busy || savedMessage) return;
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
  }, [busy, pathname, preferences.favouriteMosqueId, preferences.optionalName, ready, savedMessage]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let active = true;
    fetch("/api/public/mosques", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (active && Array.isArray(result.mosques)) setMosques(result.mosques);
      })
      .catch(() => undefined);
    return () => { active = false; document.body.style.overflow = previous; };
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
      setSavedMessage("Your preferences are saved. Welcome to Masjid Connect.");
      window.dispatchEvent(new Event("mcm:visitor-profile-saved"));
    } catch {
      // The visitor journey must never expose infrastructure errors. The
      // preferences provider retries the save quietly in the background.
      writeLocalVisitorProfile({ ...local, serverSynced: false, syncPending: true });
      setSavedMessage("Your preferences are saved on this device. You can start exploring now.");
      setError("");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-emerald-950/45 backdrop-blur-[6px] sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="visitor-welcome-title">
    <button className="absolute inset-0 cursor-default" aria-hidden="true" tabIndex={-1} />
    <div className="bottom-sheet relative max-h-[94dvh] w-full max-w-xl animate-fade-up overflow-y-auto">
      <div className="sticky top-0 z-10 rounded-t-[30px] bg-white/95 px-6 pb-2 pt-3 backdrop-blur-xl dark:bg-[#0c211a]/95 sm:hidden">
        <div className="grabber" />
      </div>
      <div className="px-6 pb-2 pt-4 sm:p-8 sm:pb-3">
        <div className="flex items-center gap-3.5">
          <BrandMark size={50} />
          <div><p className="text-[13px] font-bold text-emerald-950 dark:text-white">Masjid Connect</p><p className="mt-0.5 text-[12px] text-slate-500">Moradabad · Visitor welcome</p></div>
        </div>
        <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-champagne/12 px-3 py-1.5 text-[12px] font-bold text-champagne-dark dark:text-champagne"><Sparkles size={14} />Assalamu alaikum</div>
        <h2 id="visitor-welcome-title" className="mt-3 font-display text-[30px] font-bold leading-[1.12] tracking-[-.045em] sm:text-[34px]">Welcome. Let’s make this yours.</h2>
        <p className="mt-3 text-[15px] leading-7 text-slate-500">Tell us your name so we can personalise your visit. No account, password or full registration is needed.</p>
      </div>

      <div className="px-6 pb-6 pt-4 sm:px-8 sm:pb-8">
        {savedMessage ? <div className="text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-800"><BadgeCheck size={30} /></span>
          <h3 className="mt-5 font-display text-[26px] font-bold tracking-[-.035em]">Welcome, {name.trim()}.</h3>
          <p className="mx-auto mt-3 max-w-md text-[15px] leading-7 text-slate-500">{savedMessage}</p>
          {error && <p className="mt-3 text-[13px] text-amber-700">{error}</p>}
          <button onClick={() => { setOpen(false); window.dispatchEvent(new Event("mcm:visitor-welcome-closed")); }} className="primary-button mt-6 w-full">Continue<ArrowRight size={17} /></button>
        </div> : <form onSubmit={save}>
          <label><span className="label">Your name *</span><input value={name} onChange={(event) => { setName(event.target.value); setError(""); }} className="field" minLength={2} maxLength={80} autoComplete="name" placeholder="e.g. Ahmed Khan" required autoFocus /></label>
          <label className="mt-5 block"><span className="label">Favourite mosque <span className="font-normal text-slate-400">(optional)</span></span><span className="relative block"><MapPin className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} /><select value={mosqueId} onChange={(event) => setMosqueId(event.target.value)} className="field !pl-12"><option value="">Choose a verified mosque</option>{mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name} · {mosque.locality}</option>)}</select></span></label>
          <div className="mt-5 flex items-start gap-3 rounded-[18px] bg-emerald-950/[.035] p-4 dark:bg-white/[.04]"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-700 dark:text-champagne" /><p className="text-[13px] leading-6 text-slate-500">We use your name and favourite mosque to personalise your visit and understand which services are useful. They are never shown publicly. Read our <a href="/privacy" className="font-semibold underline underline-offset-2">Privacy Policy</a> for full details.</p></div>
          {error && <p className="mt-4 rounded-[14px] bg-rose-50 p-3.5 text-[13px] leading-6 text-rose-700">{error}</p>}
          <button disabled={busy} className="primary-button mt-6 w-full">{busy ? <LoaderCircle size={18} className="animate-spin" /> : <Check size={18} />}Save & continue<ArrowRight size={18} /></button>
          <p className="mt-4 text-center text-[12px] leading-5 text-slate-400">You can change your name or favourite mosque later in Settings.</p>
        </form>}
      </div>
    </div>
  </div>;
}
