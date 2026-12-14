"use client";

import { useState } from "react";
import {
  Activity, ArrowLeft, ArrowRight, BadgeCheck, Bell, Building2, CalendarDays, Check,
  CheckCircle2, ChevronRight, CircleAlert, ClipboardCheck, Clock3, Edit3, ExternalLink,
  Eye, FileClock, Globe2, Info, MapPin, Megaphone, MonitorCheck, MoreHorizontal, Plus,
  RefreshCw, RotateCcw, Save, Search, ShieldAlert, ShieldCheck, Trash2, UserCheck,
  UserCog, UserMinus, Users, X, Zap,
} from "lucide-react";
import { mapsUrl } from "@/lib/data";
import { displayClock, PRAYER_ORDER } from "@/lib/prayer";
import { PRAYER_LABELS, type DailyPrayers, type GlobalEvent, type Mosque, type MosqueEvent, type PrayerName } from "@/lib/types";
import type { AdminState } from "./admin-types";
import { cn } from "@/lib/utils";
import { useAdmin } from "./admin-context";
import { ADMIN_PERMISSION_DEFINITIONS, adminRoleLabel, canAdmin, type AdminPermission } from "@/lib/admin-permissions";
import { daysSince, freshnessLabel, freshnessStatus } from "@/lib/monitoring";
import { LocationAssistant } from "@/components/location-assistant";
import { isValidCoordinates } from "@/lib/location";
import { PremiumInsights } from "./admin-insights";

export interface SectionProps {
  state: AdminState;
  setState: React.Dispatch<React.SetStateAction<AdminState>>;
  notify: (message: string) => void;
  audit: (action: string, targetType: string, targetId: string, oldValues?: Record<string, unknown>, newValues?: Record<string, unknown>) => void;
  call: (name: string, payload: Record<string, unknown>) => Promise<unknown>;
  setTab: (tab: import("./admin-types").AdminTab) => void;
}

export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">{eyebrow}</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-.04em]">{title}</h1>{description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>}</div>{action}</div>;
}

export function MetricCard({ icon: Icon, label, value, note, tone = "emerald" }: { icon: typeof Building2; label: string; value: string; note: string; tone?: "emerald" | "gold" | "rose" | "blue" }) {
  const tones = { emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200", gold: "bg-champagne/20 text-champagne-dark", rose: "bg-rose-100 text-rose-700 dark:bg-rose-400/10 dark:text-rose-200", blue: "bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-200" };
  return <div className="solid-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-5"><div className="flex items-start justify-between"><div className={cn("flex h-9 w-9 items-center justify-center rounded-[14px] sm:h-10 sm:w-10 sm:rounded-2xl", tones[tone])}><Icon size={17} /></div><MoreHorizontal size={15} className="text-slate-300" /></div><p className="mt-4 text-[11px] font-medium text-slate-500 sm:mt-5 sm:text-xs">{label}</p><p className="mt-1 font-display text-[27px] font-bold tracking-[-.04em] sm:text-3xl">{value}</p><p className="mt-2 text-[9px] leading-4 text-slate-400 sm:text-[10px]">{note}</p></div>;
}

export function OverviewSection({ state, setTab }: SectionProps) {
  const admin = useAdmin();
  const can = (permission: AdminPermission) => canAdmin(admin?.permissions ?? [], permission, admin?.isSuperAdmin);
  const active = state.mosques.filter((m) => m.active).length;
  const pending = state.requests.filter((r) => r.status === "pending").length;
  const firstName = admin?.displayName?.split(" ")[0] || "Admin";
  const quickActions = [
    { icon: Plus, label: "Create mosque", tab: "mosques" as const, permission: "manage_mosques" as const },
    { icon: UserCheck, label: "Verify manager", tab: "zimmedars" as const, permission: "verify_mosques" as const },
    { icon: Globe2, label: "City event", tab: "events" as const, permission: "manage_content" as const },
    { icon: Bell, label: "Send notice", tab: "notifications" as const, permission: "manage_notifications" as const },
  ].filter((item) => can(item.permission));

  return <>
    <PageTitle
      eyebrow="Network overview"
      title={`Welcome back, ${firstName}`}
      description="A live operational summary of verified mosques, approvals, events and administrative activity."
      action={can("verify_mosques")
        ? <button onClick={() => setTab("zimmedars")} className="primary-button"><ClipboardCheck size={16} />Review requests{pending > 0 && <span className="rounded-full bg-champagne px-2 py-0.5 text-[10px] text-emerald-950">{pending}</span>}</button>
        : can("view_reports") ? <button onClick={() => setTab("analytics")} className="secondary-button"><Activity size={16} />Open reports</button> : undefined}
    />
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"><MetricCard icon={Building2} label="Total mosques" value={String(state.mosques.length)} note="Verified records in Moradabad" /><MetricCard icon={Activity} label="Active mosques" value={String(active)} note="Published and visible in directory" tone="gold" /><MetricCard icon={UserCog} label="Pending verification" value={String(pending)} note="Require independent committee confirmation" tone="rose" /><MetricCard icon={CalendarDays} label="Published events" value={String(state.mosqueEvents.filter((e) => e.status === "published").length + state.globalEvents.filter((e) => e.status === "published").length)} note="Mosque and city-wide records" tone="blue" /></div>
    <section className="mt-5 overflow-hidden rounded-[28px] border bg-white/75 dark:border-white/10 dark:bg-white/[.025]" aria-labelledby="my-access-title">
      <div className="flex flex-col gap-4 border-b bg-emerald-950/[.02] p-5 dark:bg-white/[.02] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-3.5">
          <span className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[17px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><ShieldCheck size={22} /></span>
          <div>
            <p className="eyebrow">Your access</p>
            <h2 id="my-access-title" className="mt-1 font-display text-[21px] font-bold tracking-[-.03em]">{admin ? adminRoleLabel(admin.role) : "Administrator"}</h2>
            <p className="mt-1 text-[11px] leading-5 text-slate-500">{admin?.email ?? "Verified administrator"}</p>
          </div>
        </div>
        <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold", admin?.isSuperAdmin ? "border-champagne/40 bg-champagne/15 text-champagne-dark dark:text-champagne" : "border-emerald-700/15 bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200")}>
          {admin?.isSuperAdmin ? <><ShieldCheck size={12} />Full network control</> : <><UserCheck size={12} />{admin?.permissions.length ?? 0} scoped permissions</>}
        </span>
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div><h3 className="text-sm font-bold">Permissions active on this account</h3><p className="mt-1 text-[11px] leading-5 text-slate-500">The interface shows only permitted tools; every server action checks these permissions again.</p></div>
          {admin?.isSuperAdmin && <button onClick={() => setTab("team")} className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-champagne">Manage team access<ChevronRight size={14} /></button>}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ADMIN_PERMISSION_DEFINITIONS.map((permission) => {
            const granted = can(permission.id);
            return <div key={permission.id} className={cn("flex items-start gap-2.5 rounded-[17px] border p-3", granted ? "border-emerald-700/15 bg-emerald-50/60 dark:border-emerald-400/15 dark:bg-emerald-400/[.055]" : "border-dashed bg-slate-50/60 opacity-60 dark:bg-white/[.015]")}>
              <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", granted ? "bg-emerald-700 text-white dark:bg-champagne dark:text-emerald-950" : "bg-slate-200 text-slate-400 dark:bg-white/10")}>{granted ? <Check size={12} /> : <X size={11} />}</span>
              <span><span className={cn("block text-[11px] font-bold", granted ? "text-emerald-950 dark:text-emerald-100" : "text-slate-400")}>{permission.label}</span><span className="mt-0.5 block text-[9px] leading-4 text-slate-400">{permission.description}</span></span>
            </div>;
          })}
        </div>
      </div>
    </section>

    {admin?.isSuperAdmin && <section className="mt-5 rounded-[28px] border border-emerald-950/10 bg-gradient-to-br from-white to-emerald-950/[.025] p-5 dark:border-white/10 dark:from-white/[.04] dark:to-white/[.015] sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">Owner control centre</p><h2 className="mt-1 font-display text-[21px] font-bold tracking-[-.03em]">Operations at a glance</h2></div><span className="pill w-fit"><ShieldCheck size={12} />Server-enforced access</span></div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button onClick={() => setTab("prayers")} className="rounded-[20px] border bg-white/70 p-4 text-left transition hover:border-champagne dark:bg-white/[.03]"><span className="flex items-center justify-between"><Clock3 size={16} className="text-emerald-700 dark:text-champagne" /><ChevronRight size={14} className="text-slate-300" /></span><p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Maghrib</p><p className="mt-1 font-display text-lg font-bold">{state.settings.autoMaghrib ? "Automatic" : "Paused"}</p><p className="mt-1 text-[10px] leading-4 text-slate-400">Daily Moradabad calculation</p></button>
        <button onClick={() => setTab("sheets")} className="rounded-[20px] border bg-white/70 p-4 text-left transition hover:border-champagne dark:bg-white/[.03]"><span className="flex items-center justify-between"><Activity size={16} className="text-emerald-700 dark:text-champagne" /><ChevronRight size={14} className="text-slate-300" /></span><p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Google Sheets</p><p className="mt-1 font-display text-lg font-bold">Per-entry save</p><p className="mt-1 text-[10px] leading-4 text-slate-400">No manual sync step required</p></button>
        <button onClick={() => setTab("mosques")} className="rounded-[20px] border bg-white/70 p-4 text-left transition hover:border-champagne dark:bg-white/[.03]"><span className="flex items-center justify-between"><MapPin size={16} className="text-emerald-700 dark:text-champagne" /><ChevronRight size={14} className="text-slate-300" /></span><p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Location coverage</p><p className="mt-1 font-display text-lg font-bold">{state.mosques.length - state.mosques.filter((mosque) => mosque.latitude != null || mosque.googleMapsUrl).length} missing</p><p className="mt-1 text-[10px] leading-4 text-slate-400">Map links improve directions</p></button>
        <button onClick={() => setTab("team")} className="rounded-[20px] border bg-white/70 p-4 text-left transition hover:border-champagne dark:bg-white/[.03]"><span className="flex items-center justify-between"><UserCog size={16} className="text-emerald-700 dark:text-champagne" /><ChevronRight size={14} className="text-slate-300" /></span><p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Your access</p><p className="mt-1 font-display text-lg font-bold">Super Admin</p><p className="mt-1 text-[10px] leading-4 text-slate-400">Roles & permissions controlled</p></button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-[18px] bg-emerald-950/[.035] p-3.5 dark:bg-white/[.035]"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Private phone numbers</p><p className="mt-1 text-xs font-bold">Hidden from public pages</p></div>
        <div className="rounded-[18px] bg-emerald-950/[.035] p-3.5 dark:bg-white/[.035]"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Visitor profiles</p><p className="mt-1 text-xs font-bold">{state.visitorProfiles.length} private entries</p></div>
        <div className="rounded-[18px] bg-emerald-950/[.035] p-3.5 dark:bg-white/[.035]"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Directory health</p><p className="mt-1 text-xs font-bold">{state.mosques.filter((mosque) => mosque.verified && mosque.active).length} verified & active</p></div>
      </div>
    </section>}
    <PremiumInsights state={state} setTab={setTab} />

    <section className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      <button onClick={() => setTab("mosques")} className="solid-card rounded-[22px] p-4 text-left transition hover:-translate-y-0.5">
        <span className="flex items-center justify-between"><MapPin size={16} className="text-champagne-dark dark:text-champagne" /><ChevronRight size={13} className="text-slate-300" /></span>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Missing map pins</p>
        <p className="mt-1 font-display text-[25px] font-bold">{state.mosques.filter((mosque) => mosque.latitude == null && !mosque.googleMapsUrl).length}</p>
        <p className="mt-1 text-[9px] leading-4 text-slate-400">Add a share link or current pin</p>
      </button>
      <button onClick={() => setTab("mosques")} className="solid-card rounded-[22px] p-4 text-left transition hover:-translate-y-0.5">
        <span className="flex items-center justify-between"><UserCog size={16} className="text-champagne-dark dark:text-champagne" /><ChevronRight size={13} className="text-slate-300" /></span>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Unassigned mosques</p>
        <p className="mt-1 font-display text-[25px] font-bold">{state.mosques.filter((mosque) => !mosque.zimmedarId).length}</p>
        <p className="mt-1 text-[9px] leading-4 text-slate-400">Awaiting a verified manager</p>
      </button>
      <button onClick={() => setTab("prayers")} className="solid-card rounded-[22px] p-4 text-left transition hover:-translate-y-0.5">
        <span className="flex items-center justify-between"><Clock3 size={16} className="text-champagne-dark dark:text-champagne" /><ChevronRight size={13} className="text-slate-300" /></span>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">No published times</p>
        <p className="mt-1 font-display text-[25px] font-bold">{state.mosques.filter((mosque) => !state.prayerSchedules[mosque.id]).length}</p>
        <p className="mt-1 text-[9px] leading-4 text-slate-400">Manual values persist once published</p>
      </button>
      <button onClick={() => setTab("prayers")} className="solid-card rounded-[22px] p-4 text-left transition hover:-translate-y-0.5">
        <span className="flex items-center justify-between"><Activity size={16} className="text-champagne-dark dark:text-champagne" /><ChevronRight size={13} className="text-slate-300" /></span>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Daily Maghrib</p>
        <p className="mt-1 font-display text-[19px] font-bold">{state.settings.autoMaghrib ? "Automatic" : "Paused"}</p>
        <p className="mt-1 text-[9px] leading-4 text-slate-400">Other manual times stay unchanged</p>
      </button>
    </section>

    <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
      {can("manage_prayers") ? <div className="solid-card rounded-[26px] p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Attention required</p><h2 className="mt-1 font-display text-lg font-bold">Prayer update monitoring</h2></div><button onClick={() => setTab("prayers")} className="text-xs font-bold text-emerald-800 dark:text-champagne">Open monitor →</button></div><div className="mt-5 space-y-3">{state.mosques.map((mosque) => { const days = daysSince(mosque.lastPrayerUpdateAt ?? state.prayerSchedules[mosque.id]?.updatedAt); const status = freshnessStatus(days, state.settings); return <button key={mosque.id} onClick={() => setTab("prayers")} className="flex w-full items-center gap-3 rounded-2xl border bg-white/50 p-3.5 text-left transition hover:border-champagne dark:bg-white/[.02]"><span className={cn("h-2.5 w-2.5 rounded-full", status.color)} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{mosque.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">Last update {freshnessLabel(days).toLowerCase()}</span></span><span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold", status.pill)}>{status.label}</span></button>; })}{state.mosques.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-xs text-slate-400">No mosque records have been published.</p>}</div></div> : <div className="solid-card rounded-[26px] p-6"><p className="eyebrow">Your access</p><h2 className="mt-1 font-display text-lg font-bold">{admin?.isSuperAdmin ? "Full network administration" : "Delegated admin workspace"}</h2><p className="mt-3 text-sm leading-6 text-slate-500">Only the controls included in your assigned role are shown. Every privileged action is checked again by the server.</p></div>}
      <div className="space-y-5">
        {quickActions.length > 0 && <div className="solid-card rounded-[26px] p-5"><p className="eyebrow">Quick actions</p><div className="mt-4 grid grid-cols-2 gap-2">{quickActions.map((item) => <QuickAction key={item.label} icon={item.icon} label={item.label} onClick={() => setTab(item.tab)} />)}</div></div>}
        <div className="rounded-[26px] bg-emerald-950 p-5 text-white"><ShieldCheck size={21} className="text-champagne" /><h3 className="mt-3 font-display font-bold">Verification principle</h3><p className="mt-2 text-xs leading-6 text-white/55">Email/Google verifies identity — never mosque authority. Confirm independently with the committee before approving access.</p></div>
      </div>
    </div>
    {admin?.isSuperAdmin && <div className="mt-6 solid-card rounded-[26px] p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Append-only trail</p><h2 className="mt-1 font-display text-lg font-bold">Recent administrative activity</h2></div><button onClick={() => setTab("security")} className="text-xs font-bold text-emerald-800 dark:text-champagne">Full audit log →</button></div><div className="mt-4 divide-y">{state.audit.slice(0, 5).map((entry) => <div key={entry.id} className="flex items-center gap-4 py-3.5"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-950/5 text-emerald-800 dark:bg-white/5 dark:text-champagne"><FileClock size={14} /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{entry.action.replaceAll("_", " ").replaceAll(".", " · ")}</p><p className="mt-0.5 text-[10px] text-slate-400">{entry.targetType} · {entry.targetId}</p></div><time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</time></div>)}{state.audit.length === 0 && <p className="py-5 text-xs text-slate-400">Administrative actions will appear here after the first audited change.</p>}</div></div>}
  </>;
}

function QuickAction({ icon: Icon, label, onClick }: { icon: typeof Plus; label: string; onClick: () => void }) { return <button onClick={onClick} className="flex flex-col items-start gap-3 rounded-2xl border bg-white/50 p-3.5 text-left text-[11px] font-bold transition hover:border-champagne dark:bg-white/[.025]"><Icon size={16} className="text-emerald-700 dark:text-champagne" />{label}</button>; }

export function MosquesSection({ state, setState, notify, audit, call }: SectionProps) {
  const admin = useAdmin();
  const canManage = canAdmin(admin?.permissions ?? [], "manage_mosques", admin?.isSuperAdmin);
  const [editing, setEditing] = useState<Mosque | null>(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = state.mosques.filter((m) => `${m.name} ${m.id} ${m.locality}`.toLowerCase().includes(query.toLowerCase()));
  async function save(mosque: Mosque) {
    const exists = state.mosques.some((m) => m.id === mosque.id);
    try {
      const result = await call("saveMosque", { mosque }) as { mosque?: Mosque; sheetsSynced?: boolean };
      const saved = result.mosque ?? mosque;
      setState((current) => ({ ...current, mosques: exists ? current.mosques.map((m) => m.id === saved.id ? saved : m) : [saved, ...current.mosques] }));
      audit(exists ? "mosque.updated" : "mosque.created", "mosque", saved.id, undefined, { name: saved.name, active: saved.active });
      notify(result.sheetsSynced
        ? `${saved.name} ${exists ? "updated" : "created"}, published and automatically saved to Google Sheets.`
        : `${saved.name} ${exists ? "updated" : "created"} and published. The Google Sheets mirror needs attention; check Google Sheets status.`);
      setEditing(null); setCreating(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The mosque could not be saved.");
    }
  }
  async function toggle(mosque: Mosque) {
    await save({ ...mosque, active: !mosque.active });
  }
  async function remove(mosque: Mosque) {
    if (mosque.zimmedarId) return notify("This mosque has an assigned Mosque Manager. Transfer or revoke that account before deletion.");
    if (!confirm(`Permanently delete ${mosque.name}? Deactivation is usually safer.`)) return;
    try {
      await call("deleteMosque", { mosqueId: mosque.id });
      setState((current) => ({ ...current, mosques: current.mosques.filter((m) => m.id !== mosque.id) }));
      audit("mosque.deleted", "mosque", mosque.id);
      notify(`${mosque.name} deleted.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The mosque could not be deleted.");
    }
  }
  return <><PageTitle eyebrow="Directory & governance" title="Mosque management" description={canManage ? "Create, verify, deactivate and safely remove mosque records. The same records power the web directory, events and reporting." : "Browse mosque records and verification status. Your delegated role is read-only for this module."} action={canManage ? <button onClick={() => setCreating(true)} className="primary-button"><Plus size={16} />Create mosque</button> : undefined} />
    <div className="solid-card overflow-hidden rounded-[26px]"><div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between"><div className="relative max-w-sm flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} className="field !min-h-10 !py-2 !pl-9 !text-xs" placeholder="Search name, ID or locality" /></div><p className="text-[10px] text-slate-400">{filtered.length} of {state.mosques.length} records</p></div>
      <div className="divide-y md:hidden">
        {filtered.map((mosque) => <article key={mosque.id} className="p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-emerald-950 text-champagne"><Building2 size={17} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-[16px] font-bold leading-snug">{mosque.name}</h3>{mosque.verified ? <BadgeCheck size={15} className="text-emerald-700 dark:text-champagne" /> : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-800">Pending</span>}</div>
              <p className="mt-1 text-[12px] leading-5 text-slate-500">{mosque.locality} · {mosque.address}</p>
              <p className="mt-1 font-mono text-[9px] text-slate-400">{mosque.id}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold", mosque.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500")}>{mosque.active ? "Active" : "Inactive"}</span>
            <span className="text-[10px] text-slate-400">{mosque.zimmedarId ? "Manager assigned" : "No manager"}</span>
            {!mosque.googleMapsUrl && mosque.latitude == null && <span className="text-[10px] font-semibold text-amber-700">Location needed</span>}
          </div>
          {canManage && <div className="mt-4 grid grid-cols-3 gap-2">
            <button onClick={() => setEditing(mosque)} className="secondary-button !min-h-11 !px-2 !text-[11px]"><Edit3 size={13} />Edit</button>
            <a href={mapsUrl(mosque)} target="_blank" rel="noreferrer" className="secondary-button !min-h-11 !px-2 !text-[11px]"><ExternalLink size={13} />Map</a>
            <button onClick={() => remove(mosque)} className="secondary-button !min-h-11 !px-2 !text-[11px] hover:!text-rose-600"><Trash2 size={13} />Delete</button>
          </div>}
        </article>)}
        {!filtered.length && <p className="p-8 text-center text-sm text-slate-500">No mosque records match this search.</p>}
      </div>
      <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[900px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]">{["Mosque", "Location", "Manager", "Verification", "Status", "Actions"].filter((heading) => canManage || heading !== "Actions").map((heading) => <th key={heading} className="table-cell !py-3 text-[9px] uppercase tracking-wider text-slate-400">{heading}</th>)}</tr></thead><tbody>{filtered.map((mosque) => <tr key={mosque.id}><td className="table-cell"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-950 text-champagne"><Building2 size={15} /></span><div><p className="font-bold">{mosque.name}</p><p className="mt-0.5 font-mono text-[9px] text-slate-400">{mosque.id}</p></div></div></td><td className="table-cell"><p className="text-xs">{mosque.locality}</p><p className="mt-0.5 max-w-[200px] truncate text-[10px] text-slate-400">{mosque.address}</p></td><td className="table-cell text-xs">{mosque.zimmedarId ? <span className="inline-flex items-center gap-1 text-emerald-700"><UserCheck size={12} />Assigned</span> : <span className="text-slate-400">Unassigned</span>}</td><td className="table-cell"><span className={cn("pill !text-[9px]", mosque.verified ? "text-emerald-700" : "text-amber-700")}>{mosque.verified ? <BadgeCheck size={11} /> : <Clock3 size={11} />}{mosque.verified ? "Verified" : "Pending"}</span></td><td className="table-cell">{canManage ? <button onClick={() => toggle(mosque)} className={cn("rounded-full px-3 py-1 text-[9px] font-bold", mosque.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500")}>{mosque.active ? "Active" : "Inactive"}</button> : <span className={cn("rounded-full px-3 py-1 text-[9px] font-bold", mosque.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500")}>{mosque.active ? "Active" : "Inactive"}</span>}</td>{canManage && <td className="table-cell"><div className="flex gap-1"><button className="icon-button !h-8 !w-8" onClick={() => setEditing(mosque)} aria-label={`Edit ${mosque.name}`}><Edit3 size={13} /></button><a className="icon-button !h-8 !w-8" href={mapsUrl(mosque)} target="_blank" rel="noreferrer" aria-label="Open location"><ExternalLink size={13} /></a><button className="icon-button !h-8 !w-8 hover:!text-rose-600" onClick={() => remove(mosque)} aria-label={`Delete ${mosque.name}`}><Trash2 size={13} /></button></div></td>}</tr>)}</tbody></table></div></div>
    {(creating || editing) && <MosqueEditor mosque={editing} mosques={state.mosques} onClose={() => { setCreating(false); setEditing(null); }} onSave={save} />}
  </>;
}

function MosqueEditor({ mosque, mosques, onClose, onSave }: { mosque: Mosque | null; mosques: Mosque[]; onClose: () => void; onSave: (mosque: Mosque) => void }) {
  const [form, setForm] = useState<Mosque>(mosque ?? { id: `mcm-${Date.now().toString(36)}`, name: "", address: "", locality: "", city: "Moradabad", state: "Uttar Pradesh", verified: false, active: true, facilities: [] });
  const [error, setError] = useState("");
  function submit(e: React.FormEvent) { e.preventDefault(); const duplicate = mosques.find((m) => m.id !== form.id && (m.name.trim().toLowerCase() === form.name.trim().toLowerCase() || (form.latitude && m.latitude === form.latitude && m.longitude === form.longitude) || m.address.trim().toLowerCase() === form.address.trim().toLowerCase())); if (duplicate) return setError(`Possible duplicate: “${duplicate.name}” already uses this name, address or exact coordinates. Review before creating another record.`); if (form.googleMapsUrl && !/^https:\/\//.test(form.googleMapsUrl)) return setError("Google Maps URL must begin with https://"); if ((form.latitude == null) !== (form.longitude == null)) return setError("Enter both latitude and longitude, or clear both."); if (form.latitude != null && form.longitude != null && !isValidCoordinates(form.latitude, form.longitude)) return setError("Enter valid mosque coordinates."); onSave({ ...form, name: form.name.trim(), address: form.address.trim() }); }
  return <Modal title={mosque ? "Edit mosque" : "Create mosque"} onClose={onClose}><form onSubmit={submit}><div className="grid gap-4 sm:grid-cols-2"><Input label="Mosque name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required /><Input label="Locality" value={form.locality} onChange={(v) => setForm({ ...form, locality: v })} required /><div className="sm:col-span-2"><Input label="Full postal address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} required /></div><Input label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} required /><Input label="State" value={form.state} onChange={(v) => setForm({ ...form, state: v })} required /><Input label="Postal code" value={form.postalCode ?? ""} onChange={(v) => setForm({ ...form, postalCode: v })} /><Input label="Official phone (private — never public)" value={form.phone ?? ""} onChange={(v) => setForm({ ...form, phone: v })} /><Input label="Official contact person (Imam / Muazzin / office)" value={form.publicContactName ?? ""} onChange={(v) => setForm({ ...form, publicContactName: v })} /><Input label="Public contact number (shown to users)" value={form.publicContactPhone ?? ""} onChange={(v) => setForm({ ...form, publicContactPhone: v })} /><div className="sm:col-span-2"><LocationAssistant idPrefix="admin-mosque" value={{ googleMapsUrl: form.googleMapsUrl ?? "", latitude: form.latitude?.toString() ?? "", longitude: form.longitude?.toString() ?? "" }} onChange={(location) => setForm({ ...form, googleMapsUrl: location.googleMapsUrl || undefined, latitude: location.latitude.trim() ? Number(location.latitude) : undefined, longitude: location.longitude.trim() ? Number(location.longitude) : undefined })} /></div><Input label="Imam name (optional)" value={form.imamName ?? ""} onChange={(v) => setForm({ ...form, imamName: v })} /><Input label="Mutawalli name (optional)" value={form.mutawalliName ?? ""} onChange={(v) => setForm({ ...form, mutawalliName: v })} /><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.maktabAvailable === true} onChange={(e) => setForm({ ...form, maktabAvailable: e.target.checked })} className="accent-emerald-900" />Maktab available</label><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.janazahAvailable === true} onChange={(e) => setForm({ ...form, janazahAvailable: e.target.checked })} className="accent-emerald-900" />Janazah facility available</label><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.charpaiAvailable === true} onChange={(e) => setForm({ ...form, charpaiAvailable: e.target.checked })} className="accent-emerald-900" />Charpai available</label>{form.charpaiAvailable && <Input label="Number of charpais" type="number" value={form.charpaiCount?.toString() ?? ""} onChange={(v) => setForm({ ...form, charpaiCount: v ? Number(v) : undefined })} />}{form.maktabAvailable && <div className="sm:col-span-2"><Input label="Maktab details (optional)" value={form.maktabDetails ?? ""} onChange={(v) => setForm({ ...form, maktabDetails: v })} /></div>}<div className="sm:col-span-2"><Input label="Facilities (comma separated)" value={(form.facilities ?? []).join(", ")} onChange={(v) => setForm({ ...form, facilities: v.split(",").map((item) => item.trim()).filter(Boolean) })} /></div><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} className="accent-emerald-900" />Verified by Super Admin</label><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-emerald-900" />Active in public directory</label></div>{error && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">{error}</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button"><Save size={15} />{mosque ? "Save changes" : "Create mosque"}</button></div></form></Modal>;
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) { return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-emerald-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}><div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl dark:bg-[#103229]"><div className="mb-6 flex items-center justify-between"><div><p className="eyebrow">Admin workspace</p><h2 className="mt-1 font-display text-xl font-bold">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={17} /></button></div>{children}</div></div>; }
export function Input({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) { return <label><span className="label">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="field" required={required} /></label>; }
