"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, BadgeCheck, BarChart3, Bell, Building2, CalendarDays, Check, CheckCircle2, ChevronRight, Download, ExternalLink, FileSpreadsheet, Globe2, Info, KeyRound, LockKeyhole, Megaphone, MonitorCheck, RefreshCw, Save, Settings, ShieldCheck, Users, Zap } from "lucide-react";
import type { SectionProps } from "./management-sections";
import { PageTitle } from "./management-sections";
import { StatusBadge } from "./zimmedar-section";
import { useAdmin } from "./admin-context";
import { canAdmin } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

export function AnalyticsSection({ state, setTab }: SectionProps) {
  const admin = useAdmin();
  const active = state.mosques.filter((m) => m.active).length;
  const verified = state.mosques.filter((m) => m.verified).length;
  const updateCounts = state.mosques.map((mosque) => ({ name: mosque.name, count: state.audit.filter((a) => a.targetId === mosque.id).length }));
  const maxUpdates = Math.max(1, ...updateCounts.map((item) => item.count));
  return <><PageTitle eyebrow="Privacy-conscious reporting" title="Network analytics" description="Operational totals below are derived from the loaded records. Visitor, notification delivery and advertising metrics remain empty until real production events are collected — no estimates are presented as facts." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat icon={Building2} label="Directory coverage" value={`${state.mosques.length} mosques`} note={`${active} active · ${verified} verified`} /><Stat icon={Users} label="Mosque Managers" value={String(state.mosques.filter((m) => m.zimmedarId).length)} note="Assigned and restricted" /><Stat icon={CalendarDays} label="Event records" value={String(state.mosqueEvents.length + state.globalEvents.length)} note="Across both event systems" /><Stat icon={Activity} label="Audit events" value={String(state.audit.length)} note="Loaded production records" /><Stat icon={Users} label="Visitor entries" value={String(state.visitorProfiles.length)} note="Private visitor directory" /></div>
    {admin?.isSuperAdmin && <div className="mt-4 grid gap-3 sm:grid-cols-3"><Stat icon={Activity} label="Visits recorded" value={String(state.visitorProfiles.reduce((sum, visitor) => sum + (visitor.visitCount ?? 0), 0))} note="Across known visitor profiles" /><Stat icon={BarChart3} label="Favourite mosque" value={topLabel(state.visitorProfiles.map((visitor) => visitor.preferredMosqueName))} note="Most selected by visitors" /><Stat icon={MonitorCheck} label="Most-opened section" value={topLabel(state.visitorProfiles.map((visitor) => visitor.mostOpenedTab))} note="Across recorded visits" /></div>}
    <div className="mt-6 grid gap-6 xl:grid-cols-2"><div className="solid-card rounded-[26px] p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Operational activity</p><h2 className="mt-1 font-display text-lg font-bold">Mosque update frequency</h2></div><BarChart3 size={18} className="text-champagne-dark" /></div><div className="mt-6 space-y-4">{updateCounts.map((item) => <div key={item.name}><div className="mb-1.5 flex justify-between text-[10px]"><span className="font-semibold">{item.name}</span><span className="text-slate-400">{item.count} audited updates</span></div><div className="h-2 overflow-hidden rounded-full bg-emerald-950/5 dark:bg-white/5"><div className="h-full rounded-full bg-emerald-800 dark:bg-champagne" style={{ width: `${(item.count / maxUpdates) * 100}%` }} /></div></div>)}</div></div>
      <div className="solid-card rounded-[26px] p-6"><p className="eyebrow">Private visitor directory</p><h2 className="mt-1 font-display text-lg font-bold">Recent visitor entries</h2><div className="mt-5 space-y-3">{state.visitorProfiles.slice(0, 8).map((visitor) => <div key={visitor.id} className="flex items-center gap-3 rounded-2xl border p-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-950 text-[10px] font-bold text-champagne">{visitor.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{visitor.name}</p><p className="mt-0.5 truncate text-[10px] text-slate-400">{visitor.preferredMosqueName ?? "No preferred mosque"}</p><p className="mt-1 text-[9px] text-slate-400">{visitor.lastVisitAt ? `Last visit ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(visitor.lastVisitAt))}` : "Visit time not recorded"}{visitor.mostOpenedTab ? ` · ${visitor.mostOpenedTab}` : ""}</p></div><span className="shrink-0 rounded-full bg-emerald-950/[.05] px-2.5 py-1 text-[9px] font-bold text-emerald-800 dark:bg-white/[.06] dark:text-champagne">{visitor.visitCount ?? 0} visits</span></div>)}{state.visitorProfiles.length === 0 && <EmptyMetric icon={Users} title="No visitor entries yet" text="Visitor names, favourite mosques and visit activity will appear here after the first successful entry." />}</div>{admin?.isSuperAdmin && <button onClick={() => setTab("sheets")} className="secondary-button mt-5 !min-h-9 !px-4 !text-[10px]"><FileSpreadsheet size={13} />Open direct workbook</button>}</div>
    </div>
  </>;
}

function Stat({ icon: Icon, label, value, note }: { icon: typeof Building2; label: string; value: string; note: string }) { return <div className="solid-card rounded-[24px] p-5"><Icon size={18} className="text-champagne-dark" /><p className="mt-4 text-[10px] font-medium text-slate-500">{label}</p><p className="mt-1 font-display text-2xl font-bold">{value}</p><p className="mt-1 text-[9px] text-slate-400">{note}</p></div>; }
function topLabel(values: (string | undefined)[]) {
  const counts = new Map<string, number>();
  for (const value of values) {
    const label = value?.trim();
    if (!label || label === "Not provided") continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
}
function EmptyMetric({ icon: Icon, title, text }: { icon: typeof Users; title: string; text: string }) { return <div className="flex gap-3 rounded-2xl border border-dashed p-4"><Icon size={16} className="mt-0.5 shrink-0 text-slate-400" /><div><p className="text-xs font-bold">{title}</p><p className="mt-1 text-[10px] leading-4 text-slate-400">{text}</p></div></div>; }

const MASTER_SHEETS = [
  { id: "MASTER_MASJID", label: "Master Mosque Directory" },
  { id: "ZIMMEDAR_USERS", label: "Mosque Manager Accounts" },
  { id: "VISITORS", label: "Visitor Analytics" },
  { id: "VISITOR_PROFILES", label: "Visitor Directory" },
  { id: "VISITOR_ACTIVITY", label: "Visitor Activity" },
  { id: "ANNOUNCEMENTS", label: "Community Announcements" },
  { id: "MANAGER_EVENTS", label: "Mosque Events" },
  { id: "MANAGER_ACTIVITY", label: "Manager Activity Log" },
  { id: "PRAYER_LOGS", label: "Prayer Update History" },
  { id: "VERIFICATION", label: "Manager Verification" },
  { id: "CITY_EVENTS", label: "City Events" },
  { id: "EVENTS", label: "Combined Community Events" },
  { id: "PLATFORM_SETTINGS", label: "Platform Settings" },
  { id: "TEAM_ACCESS", label: "Team Access & Permissions" },
  { id: "AD_SETTINGS", label: "Advertising Controls" },
  { id: "NOTIFICATIONS", label: "Notifications" },
  { id: "AUDIT_LOGS", label: "Security Audit Log" },
  { id: "MONTHLY_REPORTS", label: "Monthly Reports" },
  { id: "MOSQUE_ANALYTICS", label: "Mosque Analytics" },
  { id: "AD_REVENUE_REPORTS", label: "Advertising Reports" },
];
interface SheetsStatus {
  credentialsConfigured: boolean;
  credentialError?: string | null;
  serviceAccountEmail: string | null;
  masterSpreadsheetId: string | null;
  masterWorkbookUrl?: string | null;
  visitorSpreadsheetId?: string | null;
  visitorWorkbookUrl?: string | null;
  masterSheets?: { title: string; label: string; url: string }[];
  visitorSheets?: { title: string; label: string; url: string }[];
  missingMasterTabs?: string[];
  missingVisitorTabs?: string[];
  destinationError?: string | null;
  registryEntries: string[];
  destinationConfigured?: boolean;
  statusErrors?: string[];
  lastSync: { status?: string; completedAt?: string; errors?: string[] } | null;
}

interface SheetSyncRow {
  name: string;
  status: string;
  spreadsheetId?: string;
  tab?: string;
  rows?: number;
  error?: string;
}

export function SheetsSection({ state, notify, audit }: SectionProps) {
  const admin = useAdmin();
  const canSync = canAdmin(admin?.permissions ?? [], "manage_sheets", admin?.isSuperAdmin);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<SheetsStatus | null>(null);
  const [lastResult, setLastResult] = useState("");
  const [statusError, setStatusError] = useState("");
  const [syncFailed, setSyncFailed] = useState(false);
  const [rows, setRows] = useState<SheetSyncRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  async function loadStatus() {
    try {
      const response = await fetch("/api/admin/sheets/status", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (response.status === 404) throw new Error("The Sheets status route is not deployed. Deploy the latest source and redeploy Vercel.");
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Google Sheets status could not be loaded.");
      setStatus(result as SheetsStatus);
      setStatusError("");
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : "Google Sheets status could not be loaded.");
    }
  }

  useEffect(() => { void loadStatus(); }, []);

  async function sync() {
    setBusy(true);
    setLastResult("");
    setErrors([]);
    setSyncFailed(false);
    try {
      const response = await fetch("/api/admin/sheets/sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const result = await response.json().catch(() => ({}));
      if (Array.isArray(result.results)) setRows(result.results as SheetSyncRow[]);
      if (Array.isArray(result.errors)) setErrors(result.errors as string[]);
      if (response.status === 404) throw new Error("The Google Sheets sync route is not deployed. Deploy the latest source and redeploy Vercel.");
      if (!response.ok) {
        setSyncFailed(true);
        throw new Error(typeof result.error === "string" ? result.error : "Google Sheets synchronization failed.");
      }
      const summary = `Synchronized ${result.syncedMasters ?? 0}/${result.totalMasters ?? MASTER_SHEETS.length} master datasets and ${result.mosqueWorkbooks ?? 0} mosque datasets.`;
      setLastResult(summary);
      audit("google_sheets.sync_requested", "integration", "google-sheets");
      notify(result.status === "success" ? "Google Sheets synchronization completed." : "Google Sheets synchronization finished with warnings.");
      await loadStatus();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Synchronization failed.";
      setSyncFailed(true);
      setLastResult(message);
      notify(message);
    } finally {
      setBusy(false);
    }
  }

  const destinationConfigured = status?.destinationConfigured ?? (Boolean(status?.masterSpreadsheetId) || Boolean(status?.registryEntries.length));
  return <><PageTitle eyebrow="Server-side integration" title="Google Sheets control" description="Google Sheets is the operational record. Visitor entries, manager requests, approvals, team permissions, mosque details, prayer times, events, announcements, settings and notifications save automatically through privileged server routes. Use a full reconciliation only for repairs or historical backfills." action={canSync ? <button onClick={sync} disabled={busy} className="primary-button">{busy ? <RefreshCw size={15} className="animate-spin" /> : <RefreshCw size={15} />}Full reconciliation</button> : <span className="pill">Read-only reporting access</span>} />
    {statusError && <div className="mb-5 rounded-2xl border border-rose-500/20 bg-rose-50 p-4 text-xs leading-5 text-rose-900"><strong>Connection status unavailable:</strong> {statusError}</div>}
    {status?.credentialError && <div className="mb-5 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Credential configuration:</strong> {status.credentialError}</div>}
    {status?.statusErrors?.map((message) => <div key={message} className="mb-5 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Status detail:</strong> {message}</div>)}
    {lastResult && <div className={cn("mb-5 rounded-2xl border p-4 text-xs leading-5", syncFailed ? "border-rose-500/25 bg-rose-50 text-rose-900" : errors.length ? "border-amber-500/25 bg-amber-50 text-amber-950" : "border-blue-500/20 bg-blue-50 text-blue-900")}>{lastResult}</div>}
    {errors.length > 0 && <div className="mb-5 space-y-2 rounded-2xl border border-rose-500/20 bg-rose-50 p-4 text-xs leading-5 text-rose-900">{errors.map((error) => <p key={error}>{error}</p>)}</div>}
    {(status?.masterWorkbookUrl || status?.visitorWorkbookUrl) && <section className="relative mb-6 overflow-hidden rounded-[30px] bg-emerald-950 p-6 text-white shadow-[0_24px_70px_rgba(6,45,34,.18)] sm:p-8"><div className="geo-pattern absolute inset-0 opacity-30" /><div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"><div className="max-w-2xl"><p className="text-[11px] font-bold uppercase tracking-[.18em] text-champagne">Live operational workspace</p><h2 className="mt-3 font-display text-[28px] font-bold tracking-[-.04em] sm:text-[34px]">Your premium Google Sheets dashboard</h2><p className="mt-3 text-[14px] leading-7 text-white/60">Open the formatted workbook directly. Visitor names, favourites, visit activity, mosque records, manager details and reporting tabs stay private to authorised administration.</p></div><div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col">{status.masterWorkbookUrl && <a href={status.masterWorkbookUrl} target="_blank" rel="noreferrer" className="primary-button !bg-champagne !text-emerald-950"><FileSpreadsheet size={17} />Open master workbook<ExternalLink size={14} /></a>}{status.visitorWorkbookUrl && <a href={status.visitorWorkbookUrl} target="_blank" rel="noreferrer" className="secondary-button !border-white/15 !bg-white/10 !text-white"><Users size={17} />Open visitor workbook<ExternalLink size={14} /></a>}</div></div></section>}
    {[...(status?.masterSheets ?? []), ...(status?.visitorSheets ?? [])].length > 0 && <section className="mb-6 solid-card rounded-[26px] p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Direct worksheets</p><h3 className="mt-1 font-display text-lg font-bold">Open any live sheet</h3></div><span className="pill">Private access</span></div><div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{[...(status?.masterSheets ?? []), ...(status?.visitorSheets ?? [])].filter((sheet) => sheet.title !== "DASHBOARD").map((sheet) => <a key={`${sheet.url}-${sheet.title}`} href={sheet.url} target="_blank" rel="noreferrer" className="group flex min-h-[58px] items-center gap-3 rounded-[17px] border bg-white/60 px-3.5 py-3 transition hover:border-champagne hover:shadow-sm dark:bg-white/[.025]"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-emerald-950/[.055] text-emerald-800 dark:bg-white/[.06] dark:text-champagne"><FileSpreadsheet size={16} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[12px] font-bold">{sheet.label}</span><span className="mt-0.5 block truncate font-mono text-[8px] text-slate-400">{sheet.title}</span></span><ExternalLink size={13} className="shrink-0 text-slate-300 group-hover:text-champagne" /></a>)}</div></section>}
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]"><div className="solid-card rounded-[26px] p-6"><p className="eyebrow">Master workbook registry</p><h2 className="mt-1 font-display text-lg font-bold">Required spreadsheets</h2><div className="mt-5 grid gap-2 sm:grid-cols-2">{MASTER_SHEETS.map(({ id, label }) => { const row = rows.find((item) => item.name === id); const configured = status?.registryEntries.includes(id) || Boolean(status?.masterSpreadsheetId); return <div key={id} className="flex items-center gap-3 rounded-xl border bg-white/50 p-3 dark:bg-white/[.025]"><FileSpreadsheet size={15} className="shrink-0 text-emerald-700 dark:text-champagne" /><span className="min-w-0 flex-1 truncate text-[10px] font-bold">{label}</span><span className={cn("text-[8px] font-bold uppercase", row?.status === "synced" ? "text-emerald-600" : row?.status === "error" ? "text-rose-600" : configured ? "text-emerald-600" : "text-slate-400")}>{row?.status === "synced" ? `${row.rows ?? 0} rows` : row?.status ?? (configured ? "Ready" : "Not configured")}</span></div>; })}</div><div className="mt-5 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><p className="text-xs font-bold">Individual mosque workbooks</p><p className="mt-1 text-[10px] leading-5 text-slate-500">{state.mosques.filter((m) => m.verified).length} verified mosques are eligible. When a per-mosque workbook mapping exists it is refreshed; otherwise the master workbook receives mosque-specific profile, timing, event and announcement tabs.</p></div></div>
      <div className="space-y-5"><div className="solid-card rounded-[26px] p-6"><h3 className="font-display font-bold">Connection status</h3><div className="mt-4 space-y-3 text-xs leading-5 text-slate-500"><StatusLine ok={Boolean(status?.credentialsConfigured)} label="Server credentials" detail={status?.credentialError ?? (status?.serviceAccountEmail ? `Service account: ${status.serviceAccountEmail}` : "Add GOOGLE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_JSON in Vercel.")} /><StatusLine ok={destinationConfigured} label="Destination workbook" detail={status?.destinationError ?? (status?.masterSpreadsheetId ? `Master workbook: ${status.masterSpreadsheetId}` : status?.registryEntries.length ? `${status.registryEntries.length} per-master workbooks registered.` : "Set GOOGLE_SHEETS_MASTER_SPREADSHEET_URL or bootstrap the private registry.")} />
        <StatusLine ok={Boolean(status?.visitorSpreadsheetId) || Boolean(status?.masterSpreadsheetId)} label="Visitor user sheet" detail={status?.visitorSpreadsheetId ? `Separate private workbook: ${status.visitorSpreadsheetId}` : status?.masterSpreadsheetId ? "Using the Visitor Directory tab in the master workbook." : "Optional: set GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL for a separate private workbook."} />
        <StatusLine ok={status?.lastSync?.status === "success" || status?.lastSync?.status === "partial"} label="Last synchronization" detail={status?.lastSync?.status ? `${status.lastSync.status}${status.lastSync.completedAt ? ` · ${new Date(status.lastSync.completedAt).toLocaleString("en-IN")}` : ""}` : "No completed synchronization has been recorded."} />
        {(status?.masterWorkbookUrl || status?.visitorWorkbookUrl) && <div className="flex flex-wrap gap-2 pt-1">{status.masterWorkbookUrl && <a href={status.masterWorkbookUrl} target="_blank" rel="noreferrer" className="secondary-button !min-h-9 !px-3 !text-[10px]"><ExternalLink size={12} />Open master workbook</a>}{status.visitorWorkbookUrl && <a href={status.visitorWorkbookUrl} target="_blank" rel="noreferrer" className="secondary-button !min-h-9 !px-3 !text-[10px]"><ExternalLink size={12} />Open visitor user sheet</a>}</div>}
      </div></div>
      <div className="solid-card rounded-[26px] p-6"><h3 className="font-display font-bold">Setup requirements</h3><ul className="mt-4 space-y-3 text-xs leading-5 text-slate-500">
        <li className="flex gap-2"><FileSpreadsheet size={14} className="mt-0.5 shrink-0 text-emerald-700" />New workbook URLs may be pasted directly into <code>GOOGLE_SHEETS_MASTER_SPREADSHEET_URL</code> and <code>GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL</code>. Run the supplied <code>Code.gs</code> setup once, then share the workbook with the service account.</li><li className="flex gap-2"><KeyRound size={14} className="mt-0.5 shrink-0 text-champagne-dark" />Enable Google Sheets API (and Drive API if creating workbooks) in Google Cloud.</li><li className="flex gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-champagne-dark" />Keep the service-account JSON server-side in Vercel, never in browser code.</li><li className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />Share the destination Google Sheet with the service-account email as Editor.</li><li className="flex gap-2"><RefreshCw size={14} className="mt-0.5 shrink-0 text-emerald-700" />Set <code>GOOGLE_SHEETS_MASTER_SPREADSHEET_URL</code> to the new private <code>https://docs.google.com/spreadsheets/d/...</code> workbook URL and redeploy. A <code>script.google.com/macros/.../exec</code> Apps Script address is not a spreadsheet URL.</li><li className="flex gap-2"><FileSpreadsheet size={14} className="mt-0.5 shrink-0 text-emerald-700" />Optional: set <code>GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL</code> to a second private workbook for the separate visitor sheet. Leave it blank to keep visitors in the master workbook. Share either workbook with the same service account as Editor.</li></ul></div>
      <div className="rounded-[26px] bg-emerald-950 p-6 text-white"><FileSpreadsheet size={21} className="text-champagne" /><h3 className="mt-3 font-display font-bold">Real data only</h3><p className="mt-2 text-xs leading-6 text-white/55">Routine website entries no longer depend on this button. Visitor profiles, manager requests, mosque profiles, prayer times, announcements, manager events and city events are mirrored automatically on submission. Full reconciliation remains available for historical repairs. Partial failures stay visible above and in the private sync log.</p></div></div>
    </div>
  </>;
}

function StatusLine({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return <div className="flex gap-3"><span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", ok ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700")}>{ok ? <Check size={12} /> : <AlertCircle size={12} />}</span><div><p className="font-bold text-slate-700 dark:text-slate-200">{label}</p><p className="mt-0.5 break-all text-[10px] leading-4 text-slate-400">{detail}</p></div></div>;
}

export function AdsSection({ state, setState, notify, audit, call }: SectionProps) {
  const settings = state.settings;
  function update(patch: Partial<typeof settings>) { setState((current) => ({ ...current, settings: { ...current.settings, ...patch } })); }
  async function save() { try { await call("updateAdSettings", settings); audit("advertisement_settings.updated", "admin_settings", "ads", undefined, { web: settings.adsWeb, testAds: settings.testAds }); notify("Advertising settings saved to the server."); } catch (error) { notify(error instanceof Error ? error.message : "Advertising settings could not be saved."); } }
  return <><PageTitle eyebrow="Monetization controls" title="Advertisement management" description="Web inventory is controlled centrally. Ads never appear in Super Admin, Mosque Manager management, over prayer countdowns or religious announcements." action={<button onClick={save} className="primary-button"><Save size={15} />Save settings</button>} />
    <div className="grid gap-6 xl:grid-cols-2"><div className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-3"><Globe2 size={20} className="text-emerald-700" /><div><h2 className="font-display font-bold">Website · Google AdSense</h2><p className="text-[10px] text-slate-400">Responsive banner and in-content placements</p></div></div><div className="mt-6 space-y-4"><ToggleRow label="Enable website advertising" description="Requires approved AdSense account and consent where applicable." checked={settings.adsWeb} onChange={(v) => update({ adsWeb: v })} /><ToggleRow label="Use development/test configuration" description="Keep enabled until policy and consent checks pass." checked={settings.testAds} onChange={(v) => update({ testAds: v })} /></div><label className="mt-5 block"><span className="label">AdSense publisher ID</span><input className="field font-mono text-xs" placeholder="ca-pub-… (configured after approval)" disabled /></label><label className="mt-4 block"><span className="label">Public environment value</span><input className="field font-mono text-xs" value="NEXT_PUBLIC_ADSENSE_CLIENT_ID" disabled /></label></div>
      <div className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-3"><ShieldCheck size={20} className="text-emerald-700" /><div><h2 className="font-display font-bold">Placement safeguards</h2><p className="text-[10px] text-slate-400">Privacy-first, non-intrusive inventory</p></div></div><ul className="mt-6 space-y-4 text-xs leading-5 text-slate-500"><li className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />No advertising in Super Admin or Mosque Manager surfaces.</li><li className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />No ads over prayer times, countdowns, announcements or navigation controls.</li><li className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />Test configuration stays enabled until approval and consent checks pass.</li></ul></div>
    </div>
    <div className="mt-6 rounded-[26px] border bg-amber-50 p-5 text-xs leading-6 text-amber-950"><div className="flex gap-2"><AlertCircle size={17} className="mt-0.5 shrink-0" /><p><strong>Approval is not implied.</strong> An AdSense account, consent requirements, app-ads.txt and privacy disclosures must be completed with real publisher IDs before advertising can be activated.</p></div></div>
  </>;
}

function ToggleRow({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) { return <div className="flex items-center justify-between gap-4"><div><p className="text-xs font-bold">{label}</p><p className="mt-1 text-[10px] leading-4 text-slate-400">{description}</p></div><button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cn("relative h-7 w-12 shrink-0 rounded-full transition", checked ? "bg-emerald-800" : "bg-slate-300")}><span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition", checked ? "left-6" : "left-1")} /></button></div>; }

export function SecuritySection({ state, audit, notify }: SectionProps) {
  const [query, setQuery] = useState("");
  const entries = state.audit.filter((entry) => `${entry.action} ${entry.targetType} ${entry.targetId} ${entry.actorId} ${entry.actorName ?? ""} ${entry.actorEmail ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  function exportCsv() { const rows = [["timestamp", "actor_id", "actor_name", "actor_email", "actor_role", "action", "target_type", "target_id"], ...entries.map((e) => [e.createdAt, e.actorId, e.actorName ?? "", e.actorEmail ?? "", e.actorRole ?? "", e.action, e.targetType, e.targetId])]; const blob = new Blob([rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n")], { type: "text/csv" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `mcm-audit-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url); notify("Audit export created from the current filtered records."); }
  return <><PageTitle eyebrow="Restricted operations" title="Security & audit logs" description="Privileged operations are validated by Cloud Functions and Firestore Security Rules. Production audit entries are append-only and include old/new values and server timestamps." action={<button onClick={exportCsv} className="secondary-button"><Download size={15} />Export filtered CSV</button>} />
    <div className="grid gap-4 sm:grid-cols-3"><div className="solid-card rounded-[24px] p-5"><ShieldCheck size={18} className="text-emerald-700" /><p className="mt-4 font-display text-2xl font-bold">Server-issued roles</p><p className="mt-1 text-[10px] text-slate-400">Frontend role fields are never trusted.</p></div><div className="solid-card rounded-[24px] p-5"><LockKeyhole size={18} className="text-champagne-dark" /><p className="mt-4 font-display text-2xl font-bold">Private phone records</p><p className="mt-1 text-[10px] text-slate-400">Only authorised Super Admins can read.</p></div><div className="solid-card rounded-[24px] p-5"><KeyRound size={18} className="text-emerald-700" /><p className="mt-4 font-display text-2xl font-bold">Annual re-verification</p><p className="mt-1 text-[10px] text-slate-400">Suspension and transfer are audited.</p></div></div>
    <div className="solid-card mt-6 overflow-hidden rounded-[26px]"><div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between"><h2 className="font-display font-bold">Audit trail</h2><input value={query} onChange={(e) => setQuery(e.target.value)} className="field !min-h-10 max-w-sm !py-2 !text-xs" placeholder="Filter action, actor or target" /></div><div className="overflow-x-auto"><table className="w-full min-w-[850px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]">{["Timestamp", "Actor", "Action", "Target", "Change"].map((h) => <th key={h} className="table-cell !py-3 text-[9px] uppercase tracking-wider text-slate-400">{h}</th>)}</tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td className="table-cell text-[10px] text-slate-500">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</td><td className="table-cell"><p className="text-xs font-semibold">{entry.actorName ?? entry.actorEmail ?? entry.actorId}</p><p className="mt-0.5 font-mono text-[9px] text-slate-400">{entry.actorEmail ?? entry.actorId}{entry.actorRole ? ` · ${entry.actorRole}` : ""}</p></td><td className="table-cell text-xs font-bold">{entry.action}</td><td className="table-cell"><p className="text-xs">{entry.targetType}</p><p className="mt-0.5 font-mono text-[9px] text-slate-400">{entry.targetId}</p></td><td className="table-cell max-w-xs truncate font-mono text-[9px] text-slate-400">{entry.oldValues || entry.newValues ? `${JSON.stringify(entry.oldValues ?? {})} → ${JSON.stringify(entry.newValues ?? {})}` : "Security event"}</td></tr>)}</tbody></table></div></div>
  </>;
}

export function SettingsSection({ state, setState, notify, audit, call }: SectionProps) {
  const [settings, setSettings] = useState(state.settings);
  async function save() { try { const result = await call("updateAdminSettings", { settings }) as { sheetsSynced?: boolean }; setState((current) => ({ ...current, settings })); audit("admin_settings.updated", "admin_settings", "global", state.settings, settings); notify(result.sheetsSynced ? "Global settings saved to the server and automatically mirrored to Google Sheets." : "Global settings saved to the server. The Google Sheets mirror could not be updated; check the Sheets connection."); } catch (error) { notify(error instanceof Error ? error.message : "Global settings could not be saved."); } }
  const weightTotal = Object.values(settings.reliabilityWeights).reduce((sum, value) => sum + value, 0);
  return <><PageTitle eyebrow="Network configuration" title="Global app settings" description="Configure monitoring thresholds, reliability scoring, prayer calculation defaults and future city expansion. Changes are audited." action={<button onClick={save} className="primary-button"><Save size={15} />Save global settings</button>} />
    <div className="grid gap-6 xl:grid-cols-2"><section className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-2"><MonitorCheck size={18} className="text-emerald-700" /><h2 className="font-display font-bold">Reliability thresholds</h2></div><p className="mt-2 text-xs leading-5 text-slate-500">Days without a verified mosque update before the system changes status and triggers reminders.</p><div className="mt-5 grid grid-cols-3 gap-3"><NumberField label="Reminder" value={settings.reminderDays} onChange={(v) => setSettings({ ...settings, reminderDays: v })} /><NumberField label="Warning" value={settings.warningDays} onChange={(v) => setSettings({ ...settings, warningDays: v })} /><NumberField label="Inactive" value={settings.inactiveDays} onChange={(v) => setSettings({ ...settings, inactiveDays: v })} /></div><div className="mt-7 flex items-center justify-between"><h3 className="text-xs font-bold">Reliability score weights</h3><span className={cn("pill", weightTotal === 100 ? "text-emerald-700" : "text-rose-600")}>Total {weightTotal}/100</span></div><div className="mt-4 space-y-4">{Object.entries(settings.reliabilityWeights).map(([key, value]) => <label key={key} className="block"><span className="mb-2 flex justify-between text-[10px] font-semibold capitalize"><span>{key}</span><span>{value}%</span></span><input type="range" min="0" max="50" value={value} onChange={(e) => setSettings({ ...settings, reliabilityWeights: { ...settings.reliabilityWeights, [key]: Number(e.target.value) } })} className="w-full accent-emerald-900" /></label>)}</div></section>
      <section className="space-y-6"><div className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-2"><Settings size={18} className="text-champagne-dark" /><h2 className="font-display font-bold">Prayer calculation defaults</h2></div><p className="mt-2 text-xs leading-5 text-slate-500">Used only for calculated estimates. Mosque-published Jamaat times remain separate.</p><div className="mt-5 space-y-4"><label><span className="label">Calculation method</span><select className="field" value={settings.calculationMethod} onChange={(e) => setSettings({ ...settings, calculationMethod: e.target.value })}><option>Karachi (Fajr 18°, Isha 18°)</option><option>Muslim World League</option><option>Egyptian General Authority</option><option>Umm al-Qura</option><option>Custom</option></select></label><label><span className="label">Asr jurisprudence</span><select className="field" value={settings.asrMethod} onChange={(e) => setSettings({ ...settings, asrMethod: e.target.value })}><option>Hanafi</option><option>Shafi / Maliki / Hanbali</option></select></label><div className="grid grid-cols-2 gap-3"><div className="rounded-xl border p-3"><p className="text-[9px] text-slate-400">Default city</p><p className="mt-1 text-xs font-bold">Moradabad, Uttar Pradesh</p></div><div className="rounded-xl border p-3"><p className="text-[9px] text-slate-400">Coordinates / timezone</p><p className="mt-1 text-xs font-bold">28.84° N, 78.78° E · Asia/Kolkata</p></div></div>
        <div className="rounded-2xl border border-champagne/30 bg-champagne/10 p-4"><p className="text-xs font-bold">Maghrib automation</p><p className="mt-1 text-[10px] leading-4 text-slate-500">Only Maghrib advances each day. Every other manually published Azaan and Jamaat value stays unchanged until an authorised user edits it.</p><div className="mt-4 space-y-4"><ToggleRow label="Automatic daily Maghrib" description="Recalculate Maghrib for Moradabad on every public page load." checked={settings.autoMaghrib} onChange={(value) => setSettings({ ...settings, autoMaghrib: value })} /><ToggleRow label="Preserve Jamaat offset" description="If Jamaat was five minutes after Azaan, keep that offset as Azaan changes." checked={settings.autoMaghribJamaat} onChange={(value) => setSettings({ ...settings, autoMaghribJamaat: value })} /><label><span className="label">Local adjustment (minutes)</span><input type="number" min={-15} max={15} step={1} value={settings.maghribAdjustmentMinutes} onChange={(e) => setSettings({ ...settings, maghribAdjustmentMinutes: Number(e.target.value) })} className="field" /><span className="mt-1 block text-[10px] text-slate-400">Use only after cross-checking with local mosques. Range: −15 to +15 minutes.</span></label></div></div>
        <p className="rounded-xl bg-amber-50 p-3 text-[10px] leading-4 text-amber-900">Cross-check launch values against trusted local mosque schedules before production use.</p></div></div>
        <div className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-2"><Globe2 size={18} className="text-emerald-700" /><h2 className="font-display font-bold">City expansion</h2></div><div className="mt-4 space-y-2"><CityRow name="Moradabad" status="Active launch city" active /><CityRow name="Rampur" status="Architecture ready" /><CityRow name="Sambhal" status="Architecture ready" /><CityRow name="Amroha" status="Architecture ready" /></div></div></section>
    </div>
  </>;
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) { return <label><span className="label">{label} (days)</span><input type="number" min="1" max="60" value={value} onChange={(e) => onChange(Number(e.target.value))} className="field" /></label>; }
function CityRow({ name, status, active = false }: { name: string; status: string; active?: boolean }) { return <div className="flex items-center justify-between rounded-xl border p-3"><div><p className="text-xs font-bold">{name}</p><p className="mt-0.5 text-[9px] text-slate-400">{status}</p></div><span className={cn("h-2 w-2 rounded-full", active ? "bg-emerald-500" : "bg-slate-300")} /></div>; }
