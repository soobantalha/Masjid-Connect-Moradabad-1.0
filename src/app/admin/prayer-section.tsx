"use client";

import { useEffect, useState } from "react";
import { Activity, BadgeCheck, CalendarDays, ChevronRight, CircleAlert, Clock3, Edit3, History, RotateCcw, Save, ShieldCheck } from "lucide-react";
import {
  applyAutomaticMaghrib,
  calculateMoradabadPrayers,
  dateFromKey,
  dateKeyInMoradabad,
  displayClock,
  PRAYER_ORDER,
} from "@/lib/prayer";
import { daysSince, freshnessLabel, freshnessStatus } from "@/lib/monitoring";
import { PRAYER_LABELS, type DailyPrayers, type Mosque, type PrayerName } from "@/lib/types";
import type { SectionProps } from "./management-sections";
import { Modal, PageTitle } from "./management-sections";
import { cn } from "@/lib/utils";
import { useAdmin } from "./admin-context";

export function reliabilityScore(mosque: Mosque, days: number) {
  const verification = mosque.verified ? 25 : 0;
  const freshness = Math.max(0, Math.round(30 * (1 - days / 15)));
  const activity = mosque.active ? 15 : 0;
  const fields = [mosque.name, mosque.address, mosque.locality, mosque.latitude ?? mosque.googleMapsUrl, mosque.phone];
  const completeness = Math.round(20 * fields.filter(Boolean).length / fields.length);
  const events = 8;
  return { total: Math.min(100, verification + freshness + activity + completeness + events), verification, freshness, activity, completeness, events };
}

export function PrayerMonitoringSection({ state, setState, notify, audit, call }: SectionProps) {
  const admin = useAdmin();
  const [editing, setEditing] = useState<Mosque | null>(null);
  const [automation, setAutomation] = useState({
    autoMaghrib: state.settings.autoMaghrib,
    autoMaghribJamaat: state.settings.autoMaghribJamaat,
    maghribAdjustmentMinutes: state.settings.maghribAdjustmentMinutes,
  });
  const [automationSaving, setAutomationSaving] = useState(false);
  useEffect(() => {
    setAutomation({
      autoMaghrib: state.settings.autoMaghrib,
      autoMaghribJamaat: state.settings.autoMaghribJamaat,
      maghribAdjustmentMinutes: state.settings.maghribAdjustmentMinutes,
    });
  }, [state.settings.autoMaghrib, state.settings.autoMaghribJamaat, state.settings.maghribAdjustmentMinutes]);
  const [history, setHistory] = useState<Record<string, DailyPrayers[]>>({});
  const [schedules, setSchedules] = useState<Record<string, DailyPrayers>>(() =>
    Object.fromEntries(Object.entries(state.prayerSchedules).map(([id, schedule]) => [id, schedule.timings])),
  );
  useEffect(() => {
    setSchedules((current) => ({
      ...current,
      ...Object.fromEntries(Object.entries(state.prayerSchedules).map(([id, schedule]) => [id, schedule.timings])),
    }));
  }, [state.prayerSchedules]);
  async function save(mosque: Mosque, next: DailyPrayers) {
    const old = schedules[mosque.id];
    try {
      const result = await call("adminCorrectPrayerTimes", { mosqueId: mosque.id, timings: next }) as { sheetsSynced?: boolean };
      setHistory((current) => ({ ...current, [mosque.id]: [old, ...(current[mosque.id] ?? [])].filter(Boolean).slice(0, 5) as DailyPrayers[] }));
      setSchedules((current) => ({ ...current, [mosque.id]: next }));
      setState((current) => ({
        ...current,
        prayerSchedules: {
          ...current.prayerSchedules,
          [mosque.id]: {
            mosqueId: mosque.id,
            date: new Date().toISOString().slice(0, 10),
            timings: next,
            source: "mosque-verified",
            updatedAt: new Date().toISOString(),
          },
        },
      }));
      audit("prayer_times.admin_corrected", "mosque", mosque.id, { timings: old }, { timings: next });
      notify(result.sheetsSynced
        ? `Timing correction published for ${mosque.name} and automatically saved to Google Sheets with its audit trail.`
        : `Timing correction published for ${mosque.name} with an audit trail. The Google Sheets mirror needs attention.`);
      setEditing(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The timing correction could not be published.");
    }
  }
  async function restore(mosque: Mosque) {
    const current = schedules[mosque.id];
    try {
      const result = await call("restorePrayerTimes", { mosqueId: mosque.id }) as { timings?: DailyPrayers; sheetsSynced?: boolean };
      if (!result.timings) throw new Error("The server did not return the restored timings.");
      setHistory((items) => ({ ...items, [mosque.id]: [current, ...(items[mosque.id] ?? [])].filter(Boolean).slice(0, 5) as DailyPrayers[] }));
      setSchedules((items) => ({ ...items, [mosque.id]: result.timings! }));
      audit("prayer_times.restored", "mosque", mosque.id, { timings: current }, { timings: result.timings });
      notify(result.sheetsSynced
        ? `Previous timing snapshot restored for ${mosque.name} and automatically saved to Google Sheets.`
        : `Previous timing snapshot restored for ${mosque.name}. The Google Sheets mirror needs attention.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "No previous timing snapshot could be restored.");
    }
  }
  async function saveAutomation() {
    setAutomationSaving(true);
    const settings = { ...state.settings, ...automation };
    try {
      const result = await call("updateAdminSettings", { settings }) as { sheetsSynced?: boolean };
      setState((current) => ({ ...current, settings }));
      audit("admin_settings.maghrib_automation_updated", "admin_settings", "global", state.settings, settings);
      notify(result.sheetsSynced
        ? "Maghrib automation saved to the server and automatically mirrored to Google Sheets. Public times use it on their next refresh."
        : "Maghrib automation saved to the server. The Google Sheets mirror could not be updated; check the Sheets connection.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Maghrib automation could not be saved.");
    } finally {
      setAutomationSaving(false);
    }
  }

  const todayKey = dateKeyInMoradabad();
  const tomorrowDate = new Date(dateFromKey(todayKey).getTime() + 86_400_000);
  const automationSettings = {
    enabled: automation.autoMaghrib,
    adjustJamaat: automation.autoMaghribJamaat,
    adjustmentMinutes: automation.maghribAdjustmentMinutes,
  };
  const todayMaghrib = applyAutomaticMaghrib(calculateMoradabadPrayers(dateFromKey(todayKey)), dateFromKey(todayKey), automationSettings).maghrib;
  const tomorrowMaghrib = applyAutomaticMaghrib(calculateMoradabadPrayers(tomorrowDate), tomorrowDate, automationSettings).maghrib;

  return <><PageTitle eyebrow="Reliability operations" title="Prayer monitoring" description="Manual Azaan and Jamaat values remain persistent until an authorised update. Maghrib is the automatic daily exception. Every correction retains old/new values and a complete audit trail." />
    {admin?.isSuperAdmin && <section className="mb-6 overflow-hidden rounded-[28px] border border-champagne/30 bg-gradient-to-br from-emerald-950 to-[#123d32] p-5 text-white shadow-[0_20px_60px_rgba(6,45,34,.15)] sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1.5 rounded-full border border-champagne/30 bg-champagne/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-champagne"><ShieldCheck size={12} />Super Admin control</span><span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold", automation.autoMaghrib ? "bg-emerald-400/15 text-emerald-200" : "bg-white/10 text-white/60")}>{automation.autoMaghrib ? "Automatic" : "Paused"}</span></div>
          <h2 className="mt-3 font-display text-[23px] font-bold tracking-[-.03em]">Daily Maghrib for Moradabad</h2>
          <p className="mt-2 text-[13px] leading-6 text-white/60">Fajr, Sunrise, Dhuhr, Asr and Isha never change through this control. Maghrib advances automatically each day; the optional Jamaat offset keeps its published relative timing.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:min-w-[290px]">
          <div className="rounded-[20px] border border-white/10 bg-white/[.07] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-white/45">Today</p><p className="mt-1 font-display text-[25px] font-bold tabular-nums">{displayClock(todayMaghrib.azaan)}</p><p className="mt-1 text-[10px] text-white/45">Jamaat {displayClock(todayMaghrib.jamaat)}</p></div>
          <div className="rounded-[20px] border border-white/10 bg-white/[.07] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-white/45">Tomorrow</p><p className="mt-1 font-display text-[25px] font-bold tabular-nums">{displayClock(tomorrowMaghrib.azaan)}</p><p className="mt-1 text-[10px] text-white/45">Jamaat {displayClock(tomorrowMaghrib.jamaat)}</p></div>
        </div>
      </div>
      <div className="mt-5 grid gap-3 border-t border-white/10 pt-5 sm:grid-cols-3">
        <button type="button" role="switch" aria-checked={automation.autoMaghrib} onClick={() => setAutomation((current) => ({ ...current, autoMaghrib: !current.autoMaghrib }))} className="flex items-center justify-between gap-3 rounded-[18px] border border-white/10 bg-white/[.05] p-3.5 text-left"><span><span className="block text-[12px] font-bold">Daily automation</span><span className="mt-0.5 block text-[10px] text-white/45">Recalculate every day</span></span><span className={cn("relative h-6 w-11 shrink-0 rounded-full transition", automation.autoMaghrib ? "bg-champagne" : "bg-white/20")}><span className={cn("absolute top-1 h-4 w-4 rounded-full bg-white shadow transition", automation.autoMaghrib ? "left-6" : "left-1")} /></span></button>
        <button type="button" role="switch" aria-checked={automation.autoMaghribJamaat} onClick={() => setAutomation((current) => ({ ...current, autoMaghribJamaat: !current.autoMaghribJamaat }))} className="flex items-center justify-between gap-3 rounded-[18px] border border-white/10 bg-white/[.05] p-3.5 text-left"><span><span className="block text-[12px] font-bold">Jamaat offset</span><span className="mt-0.5 block text-[10px] text-white/45">Preserve published gap</span></span><span className={cn("relative h-6 w-11 shrink-0 rounded-full transition", automation.autoMaghribJamaat ? "bg-champagne" : "bg-white/20")}><span className={cn("absolute top-1 h-4 w-4 rounded-full bg-white shadow transition", automation.autoMaghribJamaat ? "left-6" : "left-1")} /></span></button>
        <label className="rounded-[18px] border border-white/10 bg-white/[.05] p-3.5"><span className="block text-[12px] font-bold">Local adjustment</span><span className="mt-1 flex items-center gap-2"><input aria-label="Maghrib local adjustment in minutes" type="number" min={-15} max={15} value={automation.maghribAdjustmentMinutes} onChange={(e) => setAutomation((current) => ({ ...current, maghribAdjustmentMinutes: Number(e.target.value) }))} className="h-9 w-20 rounded-xl border border-white/15 bg-white/10 px-2 text-sm font-bold text-white outline-none" /><span className="text-[10px] text-white/45">minutes (−15 to +15)</span></span></label>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-[10px] leading-5 text-white/45">Changes are server-validated, audited and applied to public pages after their short cache refresh.</p><button onClick={saveAutomation} disabled={automationSaving} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[15px] bg-champagne px-5 py-2.5 text-[13px] font-bold text-emerald-950 transition hover:bg-champagne-light disabled:opacity-50"><Save size={15} />{automationSaving ? "Saving…" : "Save Maghrib control"}</button></div>
    </section>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{state.mosques.map((mosque) => { const scheduleRecord = state.prayerSchedules[mosque.id]; const days = daysSince(mosque.lastPrayerUpdateAt ?? scheduleRecord?.updatedAt); const status = freshnessStatus(days, state.settings); const score = reliabilityScore(mosque, days ?? 99); const current = schedules[mosque.id]; const displayed = current ? applyAutomaticMaghrib(current, dateFromKey(todayKey), automationSettings) : null; return <article key={mosque.id} className="solid-card rounded-[24px] p-5"><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", status.color)} /><h3 className="font-display text-sm font-bold">{mosque.name}</h3></div><p className="mt-1 text-[10px] text-slate-400">{mosque.locality} · {days == null ? "No verified update" : `Updated ${freshnessLabel(days).toLowerCase()}`}</p></div><span className={cn("rounded-full px-2.5 py-1 text-[8px] font-bold", status.pill)}>{status.label}</span></div><div className="mt-5 flex items-end justify-between"><div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Reliability score</p><p className="mt-1 font-display text-3xl font-bold">{score.total}<span className="text-sm text-slate-400">/100</span></p></div><div className="text-right text-[10px] text-slate-400"><p>Verification {score.verification}/25</p><p className="mt-1">Freshness {score.freshness}/30</p></div></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-emerald-950/5 dark:bg-white/10"><div className={cn("h-full rounded-full", score.total >= 75 ? "bg-emerald-600" : score.total >= 50 ? "bg-amber-500" : "bg-rose-500")} style={{ width: `${score.total}%` }} /></div>{displayed && <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-4 text-center"><MiniTime label="Fajr" value={displayed.fajr.jamaat} /><MiniTime label="Dhuhr" value={displayed.dhuhr.jamaat} /><MiniTime label="Maghrib · auto" value={displayed.maghrib.jamaat} /></div>}{scheduleRecord?.updatedByName && <p className="mt-3 text-[9px] text-slate-400">Last published by {scheduleRecord.updatedByName}</p>}<div className="mt-4 flex gap-2"><button onClick={() => setEditing(mosque)} className="secondary-button !min-h-9 flex-1 !px-3 !py-2 !text-[10px]"><Edit3 size={12} />Correct timings</button><button onClick={() => restore(mosque)} className="icon-button !h-9 !w-9" aria-label={`Restore previous timings for ${mosque.name}`}><RotateCcw size={13} /></button></div></article>; })}</div>
    <div className="mt-6 flex gap-3 rounded-2xl border bg-blue-50 p-4 text-xs leading-5 text-blue-900 dark:bg-blue-400/10 dark:text-blue-100"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>Thresholds are configurable: reminder after {state.settings.reminderDays} days, warning after {state.settings.warningDays} days and inactive alert after {state.settings.inactiveDays} days. Automatic reminders are scheduled by Cloud Functions in production.</p></div>
    {editing && <TimingCorrection mosque={editing} timings={schedules[editing.id]} onClose={() => setEditing(null)} onSave={(next) => save(editing, next)} />}
  </>;
}

function MiniTime({ label, value }: { label: string; value?: string }) { return <div><p className="text-[8px] uppercase tracking-wider text-slate-400">{label}</p><p className="mt-1 text-[11px] font-bold tabular-nums">{displayClock(value).replace(" ", "")}</p></div>; }

function TimingCorrection({ mosque, timings, onClose, onSave }: { mosque: Mosque; timings?: DailyPrayers; onClose: () => void; onSave: (timings: DailyPrayers) => void }) {
  const fallback: DailyPrayers = { fajr: { azaan: "05:30" }, sunrise: { azaan: "07:00" }, dhuhr: { azaan: "12:15" }, asr: { azaan: "15:30" }, maghrib: { azaan: "17:30" }, isha: { azaan: "18:50" } };
  const [draft, setDraft] = useState<DailyPrayers>(timings ?? fallback);
  function update(name: PrayerName, field: "azaan" | "jamaat", value: string) { setDraft((current) => ({ ...current, [name]: { ...current[name], [field]: value || undefined } })); }
  return <Modal title={`Correct timings · ${mosque.name}`} onClose={onClose}><div className="mb-5 rounded-2xl border border-amber-500/20 bg-amber-50 p-4 text-xs leading-5 text-amber-950">Manual corrections are attributed to the signed-in administrator. The previous schedule is retained as a restorable snapshot and both versions enter the audit log.</div><div className="space-y-3">{PRAYER_ORDER.map((name) => <div key={name} className="grid grid-cols-[1fr_1fr_1fr] items-center gap-3"><div><p className="text-sm font-bold">{PRAYER_LABELS[name].en}</p><p className="text-[9px] text-slate-400">was {displayClock(timings?.[name].jamaat ?? timings?.[name].azaan)}</p></div><input aria-label={`${name} Azaan`} type="time" className="field !min-h-10 !px-3 !py-2 !text-xs" value={draft[name].azaan} onChange={(e) => update(name, "azaan", e.target.value)} /><input aria-label={`${name} Jamaat`} type="time" className="field !min-h-10 !px-3 !py-2 !text-xs" value={draft[name].jamaat ?? ""} disabled={name === "sunrise"} onChange={(e) => update(name, "jamaat", e.target.value)} /></div>)}</div><div className="mt-6 flex justify-end gap-3"><button className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" onClick={() => onSave(draft)}><Save size={15} />Save correction & audit</button></div></Modal>;
}
