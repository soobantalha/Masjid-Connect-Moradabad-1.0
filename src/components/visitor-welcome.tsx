"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, BadgeCheck, Check, LoaderCircle, MapPin, ShieldCheck, Sparkles, X } from "lucide-react";
import { usePreferences } from "@/lib/preferences";
import { localProfileId, readLocalVisitorProfile, syncVisitorProfile, writeLocalVisitorProfile, VISITOR_PROFILE_KEY, VISITOR_WELCOME_KEY, type LocalVisitorProfile } from "@/lib/visitor-profile";

export { VISITOR_PROFILE_KEY, VISITOR_WELCOME_KEY } from "@/lib/visitor-profile";

type MosqueOption = { id: string; name: string; locality: string };

export function VisitorWelcome() {
  const pathname = usePathname();
  const { preferences, updatePreferences, ready } = usePreferences();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mosqueId, setMosqueId] = useState("");
  const [mosques, setMosques] = useState<MosqueOption[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    if (!ready) return;
    const publicWelcome =
      pathname === "/" ||
      pathname === "/home" ||
      pathname === "/mosques" ||
      pathname.startsWith("/mosques/") ||
      pathname === "/events" ||
      pathname === "/about";
    if (!publicWelcome) return;
    try {
      if (localStorage.getItem(VISITOR_WELCOME_KEY) === "done") return;
      if (localStorage.getItem(VISITOR_PROFILE_KEY)) return;
    } catch {
      return;
    }
    setName(preferences.optionalName ?? "");
    setMosqueId(preferences.favouriteMosqueId ?? "");
    const timer = window.setTimeout(() => setOpen(true), 700);
    return () => window.clearTimeout(timer);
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

  function rememberLocal(profileId: string) {
    const previous = readLocalVisitorProfile();
    const profile: LocalVisitorProfile = {
      id: profileId,
      name: name.trim(),
      preferredMosqueId: mosqueId || null,
      locale: preferences.locale,
      consentedToSheets: consent,
      savedAt: new Date().toISOString(),
      serverSynced: consent ? previous?.serverSynced === true : false,
      syncPending: consent,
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
    if (name.trim().length < 2) return setError("Enter your name, or choose Skip for now.");
    setBusy(true);
    setError("");
    const profileId = localProfileId(readLocalVisitorProfile());
    try {
      const local = rememberLocal(profileId);
      if (!consent) {
        setSavedMessage("Saved privately on this device. No visitor profile was sent to the server.");
        return;
      }
      try {
        const result = await syncVisitorProfile(local);
        writeLocalVisitorProfile({
          ...local,
          serverSynced: true,
          syncPending: !result.sheetsSynced,
          lastSyncedAt: new Date().toISOString(),
        });
        setSavedMessage(result.sheetsSynced
          ? "Profile saved on this device and synced to the private visitor sheet."
          : "Profile saved on this device and in the private admin records. The visitor sheet will update after the next successful sync.");
      } catch (cause) {
        writeLocalVisitorProfile({ ...local, serverSynced: false, syncPending: true });
        setSavedMessage("Your profile is saved on this device. Server sync is unavailable right now; you can retry from Settings.");
        setError(cause instanceof Error ? cause.message : "Server sync failed.");
      }
    } catch (cause) {
      setSavedMessage("Your profile is saved on this device. Server sync is unavailable right now; you can update it later from Settings.");
      setError(cause instanceof Error ? cause.message : "Server sync failed.");
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    try {
      localStorage.setItem(VISITOR_WELCOME_KEY, "done");
    } catch {
      // The visitor can still continue when storage is unavailable.
    }
    setOpen(false);
  }

  if (!open) return null;

  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-emerald-950/45 p-3 backdrop-blur-md sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="visitor-welcome-title">
    <div className="w-full max-w-xl overflow-hidden rounded-[32px] border border-white/60 bg-white shadow-2xl dark:border-white/10 dark:bg-[#103229]">
      <div className="relative overflow-hidden bg-emerald-950 px-6 py-7 text-white sm:px-8">
        <div className="geo-pattern absolute inset-0 opacity-70" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-champagne text-emerald-950"><Sparkles size={21} /></span><button onClick={skip} className="rounded-full border border-white/15 p-2 text-white/60 transition hover:bg-white/10 hover:text-white" aria-label="Skip for now"><X size={17} /></button></div>
          <p className="mt-5 text-[10px] font-bold uppercase tracking-[.22em] text-champagne">Assalamu alaikum</p>
          <h2 id="visitor-welcome-title" className="mt-2 font-display text-3xl font-bold tracking-[-.045em]">Make Masjid Connect yours.</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-white/60">Tell us your name and preferred mosque. No account or password is needed.</p>
        </div>
      </div>
      <div className="p-6 sm:p-8">
        {savedMessage ? <div className="text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800"><BadgeCheck size={27} /></span><h3 className="mt-5 font-display text-2xl font-bold">Welcome, {name.trim()}.</h3><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">{savedMessage}</p>{error && <p className="mt-3 text-xs text-amber-700">{error}</p>}<button onClick={() => setOpen(false)} className="primary-button mt-6">Continue<ArrowRight size={16} /></button></div> : <form onSubmit={save}>
          <label><span className="label">Your name</span><input value={name} onChange={(event) => { setName(event.target.value); setError(""); }} className="field" maxLength={80} autoComplete="name" placeholder="e.g. Ahmed Khan" autoFocus /></label>
          <label className="mt-5 block"><span className="label">Preferred mosque <span className="font-normal text-slate-400">(optional)</span></span><span className="relative block"><MapPin className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><select value={mosqueId} onChange={(event) => setMosqueId(event.target.value)} className="field !pl-11"><option value="">Choose a verified mosque</option>{mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name} · {mosque.locality}</option>)}</select></span></label>
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-800" /><span><span className="flex items-center gap-1.5 text-xs font-bold"><ShieldCheck size={14} className="text-emerald-700" />Private admin reporting</span><span className="mt-1 block text-[11px] leading-5 text-slate-500">Optional: also save my name and preferred mosque in the private admin records and Google Sheet. Leave unchecked to keep everything only on this device. No email, phone or precise location is collected.</span></span></label>
          {error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs leading-5 text-rose-700">{error}</p>}
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between"><button type="button" onClick={skip} className="secondary-button">Skip for now</button><button disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}Save my profile<ArrowRight size={16} /></button></div>
          <p className="mt-4 text-center text-[10px] leading-4 text-slate-400">You can change your name and favourite mosque later in Settings.</p>
        </form>}
      </div>
    </div>
  </div>;
}
