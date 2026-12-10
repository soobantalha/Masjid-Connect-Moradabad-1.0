"use client";

import { useEffect, useState } from "react";
import { Activity, BadgeCheck, CalendarDays, ChevronRight, CircleAlert, Clock3, Edit3, History, RotateCcw, Save, ShieldCheck } from "lucide-react";
import { displayClock, PRAYER_ORDER } from "@/lib/prayer";
import { daysSince, freshnessLabel, freshnessStatus } from "@/lib/monitoring";
import { PRAYER_LABELS, type DailyPrayers, type Mosque, type PrayerName } from "@/lib/types";
import type { SectionProps } from "./management-sections";
import { Modal, PageTitle } from "./management-sections";
import { cn } from "@/lib/utils";

export function reliabilityScore(mosque: Mosque, days: number) {
  const verification = mosque.verified ? 25 : 0;
  const freshness = Math.max(0, Math.round(30 * (1 - days / 15)));
  const activity = mosque.active ? 15 : 0;
  const fields = [mosque.name, mosque.address, mosque.locality, mosque.latitude, mosque.longitude, mosque.phone];
  const completeness = Math.round(20 * fields.filter(Boolean).length / fields.length);
  const events = 8;
  return { total: Math.min(100, verification + freshness + activity + completeness + events), verification, freshness, activity, completeness, events };
}

export function PrayerMonitoringSection({ state, setState, notify, audit, call }: SectionProps) {
  const [editing, setEditing] = useState<Mosque | null>(null);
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
      await call("adminCorrectPrayerTimes", { mosqueId: mosque.id, timings: next });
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
      notify(`Timing correction published for ${mosque.name}; old and new values were added to the audit trail.`);
      setEditing(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The timing correction could not be published.");
    }
  }
  async function restore(mosque: Mosque) {
    const current = schedules[mosque.id];
    try {
      const result = await call("restorePrayerTimes", { mosqueId: mosque.id }) as { timings?: DailyPrayers };
      if (!result.timings) throw new Error("The server did not return the restored timings.");
      setHistory((items) => ({ ...items, [mosque.id]: [current, ...(items[mosque.id] ?? [])].filter(Boolean).slice(0, 5) as DailyPrayers[] }));
      setSchedules((items) => ({ ...items, [mosque.id]: result.timings! }));
      audit("prayer_times.restored", "mosque", mosque.id, { timings: current }, { timings: result.timings });
      notify(`Previous timing snapshot restored for ${mosque.name}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "No previous timing snapshot could be restored.");
    }
  }
  return <><PageTitle eyebrow="Reliability operations" title="Prayer monitoring" description="Track freshness, compare old and new values, restore previous snapshots and correct timings with a complete audit trail. Calculated estimates never count as verified mosque updates." />
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{state.mosques.map((mosque) => { const scheduleRecord = state.prayerSchedules[mosque.id]; const days = daysSince(mosque.lastPrayerUpdateAt ?? scheduleRecord?.updatedAt); const status = freshnessStatus(days, state.settings); const score = reliabilityScore(mosque, days ?? 99); const current = schedules[mosque.id]; return <article key={mosque.id} className="solid-card rounded-[24px] p-5"><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", status.color)} /><h3 className="font-display text-sm font-bold">{mosque.name}</h3></div><p className="mt-1 text-[10px] text-slate-400">{mosque.locality} · {days == null ? "No verified update" : `Updated ${freshnessLabel(days).toLowerCase()}`}</p></div><span className={cn("rounded-full px-2.5 py-1 text-[8px] font-bold", status.pill)}>{status.label}</span></div><div className="mt-5 flex items-end justify-between"><div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Reliability score</p><p className="mt-1 font-display text-3xl font-bold">{score.total}<span className="text-sm text-slate-400">/100</span></p></div><div className="text-right text-[10px] text-slate-400"><p>Verification {score.verification}/25</p><p className="mt-1">Freshness {score.freshness}/30</p></div></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-emerald-950/5 dark:bg-white/10"><div className={cn("h-full rounded-full", score.total >= 75 ? "bg-emerald-600" : score.total >= 50 ? "bg-amber-500" : "bg-rose-500")} style={{ width: `${score.total}%` }} /></div>{current && <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-4 text-center"><MiniTime label="Fajr" value={current.fajr.jamaat} /><MiniTime label="Dhuhr" value={current.dhuhr.jamaat} /><MiniTime label="Maghrib" value={current.maghrib.jamaat} /></div>}{scheduleRecord?.updatedByName && <p className="mt-3 text-[9px] text-slate-400">Last published by {scheduleRecord.updatedByName}</p>}<div className="mt-4 flex gap-2"><button onClick={() => setEditing(mosque)} className="secondary-button !min-h-9 flex-1 !px-3 !py-2 !text-[10px]"><Edit3 size={12} />Correct timings</button><button onClick={() => restore(mosque)} className="icon-button !h-9 !w-9" aria-label={`Restore previous timings for ${mosque.name}`}><RotateCcw size={13} /></button></div></article>; })}</div>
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
