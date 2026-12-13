"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowRight, BadgeCheck, BarChart3, Building2, CalendarDays,
  Clock3, ExternalLink, FileSpreadsheet, Heart, Languages, MapPin,
  MousePointer2, ShieldCheck, Sparkles, UserCog, Users,
} from "lucide-react";
import type { AdminManager, AdminState } from "./admin-types";
import { useAdmin } from "./admin-context";
import { cn } from "@/lib/utils";

function countBy(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) {
    const label = value.trim();
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
}

function shortDate(value?: string) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function BarChart({ rows, empty, tone = "emerald" }: { rows: [string, number][]; empty: string; tone?: "emerald" | "gold" }) {
  const max = Math.max(1, ...rows.map((row) => row[1]));
  if (!rows.length) {
    return <p className="rounded-[18px] border border-dashed p-6 text-center text-xs leading-5 text-slate-400">{empty}</p>;
  }
  return <div className="space-y-3.5">
    {rows.map(([label, value]) => <div key={label}>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]"><span className="truncate font-semibold text-slate-600 dark:text-slate-300">{label}</span><span className="shrink-0 font-bold tabular-nums text-emerald-900 dark:text-champagne">{value}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-emerald-950/[.055] dark:bg-white/[.06]"><div className={cn("h-full rounded-full", tone === "gold" ? "bg-gradient-to-r from-champagne-dark to-champagne" : "bg-gradient-to-r from-emerald-800 to-emerald-500")} style={{ width: `${Math.max(6, Math.round((value / max) * 100))}%` }} /></div>
    </div>)}
  </div>;
}

function InsightCard({ icon: Icon, label, value, note, tone = "emerald" }: { icon: typeof Users; label: string; value: string; note: string; tone?: "emerald" | "gold" | "blue" | "rose" }) {
  const tones = {
    emerald: "bg-emerald-500/15 text-emerald-200",
    gold: "bg-champagne/20 text-champagne",
    blue: "bg-sky-400/15 text-sky-200",
    rose: "bg-rose-400/15 text-rose-200",
  };
  return <div className="rounded-[21px] border border-white/10 bg-white/[.065] p-4 backdrop-blur-xl">
    <div className="flex items-center justify-between"><span className={cn("flex h-9 w-9 items-center justify-center rounded-[13px]", tones[tone])}><Icon size={17} /></span><Sparkles size={13} className="text-white/20" /></div>
    <p className="mt-4 text-[10px] font-bold uppercase tracking-[.13em] text-white/45">{label}</p>
    <p className="mt-1 font-display text-[27px] font-bold tracking-[-.04em] text-white">{value}</p>
    <p className="mt-1.5 text-[10px] leading-4 text-white/40">{note}</p>
  </div>;
}

export function PremiumInsights({ state, setTab }: { state: AdminState; setTab: (tab: "sheets") => void }) {
  const admin = useAdmin();
  const [direct, setDirect] = useState<null | {
    visitorProfiles: AdminState["visitorProfiles"];
    managers: AdminManager[];
    mosques: AdminState["mosques"];
    loadedAt: string;
  }>(null);
  const [directError, setDirectError] = useState("");

  useEffect(() => {
    if (!admin?.isSuperAdmin) return;
    let active = true;
    fetch("/api/admin/sheets/insights", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Direct Sheets insights could not be loaded.");
        if (!active) return;
        setDirect({
          visitorProfiles: Array.isArray(result.visitorProfiles) ? result.visitorProfiles : [],
          managers: Array.isArray(result.managers) ? result.managers : [],
          mosques: Array.isArray(result.mosques) ? result.mosques : [],
          loadedAt: new Date().toISOString(),
        });
        setDirectError("");
      })
      .catch((error) => {
        if (active) setDirectError(error instanceof Error ? error.message : "Direct Sheets insights could not be loaded.");
      });
    return () => { active = false; };
  }, [admin?.isSuperAdmin]);

  // Premium intelligence is deliberately Sheets-first: no Firestore records
  // feed these dashboard calculations. Authorised admin modules may use their
  // own operational data, but this reporting surface reads the workbook only.
  const profiles = direct?.visitorProfiles ?? [];
  const insightMosques = direct?.mosques ?? [];
  const topTabs = useMemo(() => countBy(profiles.map((profile) => profile.mostOpenedTab || profile.lastTab || "Home")), [profiles]);
  const favoriteMosques = useMemo(() => countBy(profiles.map((profile) => profile.preferredMosqueName || (profile.preferredMosqueId ? insightMosques.find((mosque) => mosque.id === profile.preferredMosqueId)?.name ?? "" : ""))), [profiles, insightMosques]);
  const languages = useMemo(() => countBy(profiles.map((profile) => profile.locale === "ur" ? "Urdu" : profile.locale === "ar" ? "Arabic" : "English")), [profiles]);
  const mosqueName = (id?: string) => insightMosques.find((mosque) => mosque.id === id)?.name ?? id ?? "Not assigned";
  const managerRows = useMemo(() => [...(direct?.managers ?? [])]
    .filter((manager) => !manager.role || manager.role === "zimmedar")
    .sort((a, b) => String(a.displayName ?? "").localeCompare(String(b.displayName ?? ""))), [direct?.managers]);

  if (!admin?.isSuperAdmin) return null;

  const totalVisits = profiles.reduce((total, profile) => total + (Number.isFinite(profile.visitCount) ? Number(profile.visitCount) : 0), 0);
  const today = new Date().toDateString();
  const visitsToday = profiles.filter((profile) => {
    if (!profile.lastVisitAt) return false;
    const date = new Date(profile.lastVisitAt);
    return !Number.isNaN(date.getTime()) && date.toDateString() === today;
  }).length;
  const favoriteCoverage = profiles.length
    ? Math.round((profiles.filter((profile) => profile.preferredMosqueId || (profile.preferredMosqueName && profile.preferredMosqueName !== "Not provided")).length / profiles.length) * 100)
    : 0;
  const activeManagers = managerRows.filter((manager) => manager.status === "active").length;
  const recentVisitors = [...profiles].sort((a, b) => String(b.lastVisitAt ?? b.updatedAt ?? "").localeCompare(String(a.lastVisitAt ?? a.updatedAt ?? ""))).slice(0, 8);

  return <section className="mt-6 overflow-hidden rounded-[30px] border border-emerald-950/10 bg-emerald-950 shadow-[0_28px_80px_rgba(6,45,34,.17)] dark:border-white/10" aria-labelledby="premium-insights-title">
    <div className="relative overflow-hidden p-5 sm:p-7">
      <div className="geo-pattern pointer-events-none absolute inset-0 opacity-35" />
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-champagne/10 blur-3xl" />
      <div className="relative">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-champagne"><Sparkles size={13} />Premium intelligence</p>
            <h2 id="premium-insights-title" className="mt-2 font-display text-[26px] font-bold tracking-[-.04em] text-white sm:text-[31px]">Visitors & manager command centre</h2>
            <p className="mt-2 max-w-2xl text-[12px] leading-6 text-white/50">Live private reporting read directly from the restricted workbook: visitor preferences, section activity, mosque records and manager assignments. Nothing here is exposed on public pages.</p>
            {directError && <p className="mt-2 text-[11px] leading-5 text-amber-200">Direct workbook read: {directError} No Firestore fallback is used for this report.</p>}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[.06] px-3 text-[10px] font-bold text-white/65"><ShieldCheck size={12} className="text-champagne" />Super Admin only</span>
            <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[.06] px-3 text-[10px] font-bold text-white/65"><FileSpreadsheet size={12} className="text-champagne" />{direct ? "Direct Google Sheets" : directError ? "Workbook unavailable" : "Loading workbook…"}</span>
            <button onClick={() => setTab("sheets")} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-champagne px-3.5 text-[10px] font-bold text-emerald-950 transition hover:brightness-105"><FileSpreadsheet size={13} />Open live workbook<ArrowRight size={12} /></button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <InsightCard icon={Users} label="Visitor profiles" value={String(profiles.length)} note="Private entries with a compulsory name" />
          <InsightCard icon={MousePointer2} label="Recorded visits" value={String(totalVisits)} note="Section-level visit count, not precise tracking" tone="blue" />
          <InsightCard icon={Clock3} label="Active today" value={String(visitsToday)} note="Visitors whose latest visit is today" tone="gold" />
          <InsightCard icon={Heart} label="Favourite coverage" value={`${favoriteCoverage}%`} note="Profiles linked to a preferred mosque" tone="rose" />
          <InsightCard icon={UserCog} label="Active managers" value={String(activeManagers)} note={`${managerRows.length} manager account${managerRows.length === 1 ? "" : "s"} in the directory`} tone="gold" />
        </div>
      </div>
    </div>

    <div className="grid gap-4 bg-[#f7f8f5] p-4 dark:bg-[#0a211b] sm:p-6 xl:grid-cols-3">
      <article className="solid-card rounded-[24px] p-5">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><BarChart3 size={18} /></span><div><p className="eyebrow">Engagement</p><h3 className="mt-0.5 font-display text-lg font-bold">Most-opened sections</h3></div></div>
        <div className="mt-5"><BarChart rows={topTabs} empty="Section activity will appear after visitors begin exploring." /></div>
      </article>
      <article className="solid-card rounded-[24px] p-5">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-champagne/20 text-champagne-dark dark:text-champagne"><MapPin size={18} /></span><div><p className="eyebrow">Community preference</p><h3 className="mt-0.5 font-display text-lg font-bold">Favourite mosques</h3></div></div>
        <div className="mt-5"><BarChart rows={favoriteMosques} empty="No favourite-mosque selection has been recorded yet." tone="gold" /></div>
      </article>
      <article className="solid-card rounded-[24px] p-5">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-200"><Languages size={18} /></span><div><p className="eyebrow">Accessibility</p><h3 className="mt-0.5 font-display text-lg font-bold">Language preference</h3></div></div>
        <div className="mt-5"><BarChart rows={languages} empty="Language choices will appear with visitor profiles." /></div>
        <div className="mt-5 grid grid-cols-2 gap-2"><div className="rounded-[16px] bg-emerald-950/[.035] p-3 dark:bg-white/[.035]"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Returning</p><p className="mt-1 text-lg font-bold">{profiles.filter((profile) => (profile.visitCount ?? 0) > 1).length}</p></div><div className="rounded-[16px] bg-emerald-950/[.035] p-3 dark:bg-white/[.035]"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Verified mosques</p><p className="mt-1 text-lg font-bold">{insightMosques.filter((mosque) => mosque.verified).length}</p></div></div>
      </article>
    </div>

    <div className="grid gap-5 bg-[#f7f8f5] px-4 pb-5 dark:bg-[#0a211b] sm:px-6 sm:pb-6 xl:grid-cols-[1.1fr_.9fr]">
      <article className="solid-card overflow-hidden rounded-[24px]">
        <div className="flex items-center justify-between gap-3 border-b p-5"><div><p className="eyebrow">Private visitor register</p><h3 className="mt-1 font-display text-lg font-bold">Recent visitor profiles</h3></div><button onClick={() => setTab("sheets")} className="inline-flex min-h-9 items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-champagne">Full register<ArrowRight size={13} /></button></div>
        {recentVisitors.length ? <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="bg-emerald-950/[.025] text-[9px] uppercase tracking-[.12em] text-slate-400 dark:bg-white/[.025]"><tr><th className="px-5 py-3">Visitor</th><th className="px-3 py-3">Favourite mosque</th><th className="px-3 py-3">Last visit</th><th className="px-3 py-3">Visits</th><th className="px-5 py-3">Most opened</th></tr></thead><tbody className="divide-y">{recentVisitors.map((profile) => <tr key={profile.id} className="align-top"><td className="px-5 py-3.5"><span className="block font-bold text-emerald-950 dark:text-white">{profile.name}</span><span className="mt-0.5 block font-mono text-[9px] text-slate-400">{profile.id.slice(0, 8)}…</span></td><td className="px-3 py-3.5"><span className="block max-w-[180px] truncate">{profile.preferredMosqueName || (profile.preferredMosqueId ? mosqueName(profile.preferredMosqueId) : "Not selected")}</span></td><td className="whitespace-nowrap px-3 py-3.5 text-slate-500">{shortDate(profile.lastVisitAt ?? profile.updatedAt)}</td><td className="px-3 py-3.5 font-bold tabular-nums">{profile.visitCount ?? 0}</td><td className="px-5 py-3.5"><span className="rounded-full bg-emerald-950/[.05] px-2.5 py-1 text-[10px] font-semibold dark:bg-white/[.06]">{profile.mostOpenedTab || profile.lastTab || "Home"}</span></td></tr>)}</tbody></table></div> : <p className="p-7 text-center text-xs leading-5 text-slate-400">Visitor profiles will appear here after the first completed welcome.</p>}
      </article>

      <article className="solid-card overflow-hidden rounded-[24px]">
        <div className="flex items-center justify-between gap-3 border-b p-5"><div><p className="eyebrow">Manager coverage</p><h3 className="mt-1 font-display text-lg font-bold">Manager directory</h3></div><span className="pill">{activeManagers} active</span></div>
        {managerRows.length ? <div className="max-h-[410px] divide-y overflow-y-auto">{managerRows.slice(0, 12).map((manager: AdminManager) => <div key={manager.id} className="p-4"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-emerald-950/[.055] font-display text-xs font-bold text-emerald-800 dark:bg-white/[.06] dark:text-champagne">{(manager.displayName || "Manager").split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="truncate text-[13px] font-bold">{manager.displayName || "Unnamed manager"}</p><span className={cn("rounded-full px-2 py-0.5 text-[8px] font-bold uppercase", manager.status === "active" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200" : "bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200")}>{manager.status || "pending"}</span></div><p className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500"><Building2 size={11} /><span className="truncate">{mosqueName(manager.mosqueId)}</span></p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400"><span className="inline-flex items-center gap-1"><BadgeCheck size={11} className={manager.emailVerified ? "text-emerald-600" : "text-amber-500"} />{manager.emailVerified ? "Email verified" : "Email not verified"}</span>{manager.email && <a className="inline-flex min-h-6 items-center gap-1 font-semibold text-emerald-800 hover:underline dark:text-champagne" href={`mailto:${manager.email}`}>{manager.email}<ExternalLink size={10} /></a>}</div><p className="mt-1.5 text-[9px] text-slate-400">Next verification: {shortDate(manager.nextVerificationAt)}</p></div></div></div>)}</div> : <p className="p-7 text-center text-xs leading-5 text-slate-400">Approved Mosque Manager accounts and assignments will appear here.</p>}
      </article>
    </div>

    <div className="flex flex-col gap-2 border-t bg-white px-5 py-4 text-[10px] leading-5 text-slate-400 dark:bg-white/[.025] sm:flex-row sm:items-center sm:justify-between sm:px-7"><span className="inline-flex items-center gap-1.5"><ShieldCheck size={12} className="text-emerald-700 dark:text-champagne" />Private operational reporting only — visitor rows are never shown publicly.</span><span className="inline-flex items-center gap-1.5"><CalendarDays size={12} />{direct ? `Workbook snapshot ${shortDate(direct.loadedAt)}` : "Live data loads when the admin workspace refreshes."}<Activity size={12} className="text-emerald-600" /></span></div>
  </section>;
}
