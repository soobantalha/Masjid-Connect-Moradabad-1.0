"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, CalendarDays, ChevronDown, Navigation } from "lucide-react";
import { calculateMoradabadPrayers, dateKeyInMoradabad, displayClock, PRAYER_ORDER } from "@/lib/prayer";
import { PRAYER_LABELS } from "@/lib/types";
import { cn } from "@/lib/utils";

export function MonthlyTimetable({ verifiedToday }: { verifiedToday?: ReturnType<typeof calculateMoradabadPrayers> }) {
  const [monthOffset, setMonthOffset] = useState(0);
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const days = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(target);
  const todayKey = dateKeyInMoradabad();
  const rows = useMemo(() => Array.from({ length: days }, (_, index) => {
    const date = new Date(target.getFullYear(), target.getMonth(), index + 1, 12);
    const key = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`;
    return { date, key, timings: key === todayKey && verifiedToday ? verifiedToday : calculateMoradabadPrayers(date) };
  }), [days, target, todayKey, verifiedToday]);

  return <section className="solid-card overflow-hidden rounded-[26px]"><div className="flex flex-col gap-4 border-b p-5 sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-6"><div><p className="eyebrow">Plan ahead</p><h2 className="mt-1 font-display text-[22px] font-bold tracking-[-.03em]">Monthly Azaan timetable</h2><p className="mt-1.5 text-[13px] text-slate-500">Karachi method · Hanafi Asr · Moradabad</p></div><div className="flex items-center gap-2"><button className="icon-button !h-11 !w-11" onClick={() => setMonthOffset((v) => v - 1)} aria-label="Previous month"><ChevronDown className="rotate-90" size={16} /></button><span className="min-w-[126px] text-center text-[15px] font-bold">{monthLabel}</span><button className="icon-button !h-11 !w-11" onClick={() => setMonthOffset((v) => v + 1)} aria-label="Next month"><ChevronDown className="-rotate-90" size={16} /></button></div></div><div className="flex gap-2 border-b bg-amber-50/70 px-5 py-3 text-[13px] leading-6 text-amber-900 dark:bg-amber-400/5 dark:text-amber-100 sm:px-7"><CalendarDays size={14} className="mt-0.5 shrink-0" />Calculated Azaan estimates are shown for planning. Only today’s mosque-published Jamaat times are verified; confirm future congregation times with the mosque.</div><div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-[14px]"><thead className="bg-emerald-950/[.025] dark:bg-white/[.025]"><tr><th className="table-cell !py-3 text-[12px] uppercase tracking-wider text-slate-400">Date</th>{PRAYER_ORDER.map((name) => <th key={name} className="table-cell !py-3 text-[12px] uppercase tracking-wider text-slate-400">{PRAYER_LABELS[name].en}</th>)}</tr></thead><tbody>{rows.map(({ date, key, timings }) => <tr key={key} className={cn("transition hover:bg-emerald-950/[.025] dark:hover:bg-white/[.025]", key === todayKey && "bg-champagne/10")}><td className="table-cell"><div className="flex items-center gap-2"><span className={cn("flex h-7 w-7 items-center justify-center rounded-lg font-bold", key === todayKey ? "bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950" : "bg-emerald-950/5 dark:bg-white/5")}>{date.getDate()}</span><span className="text-[13px] text-slate-400">{new Intl.DateTimeFormat("en", { weekday: "short" }).format(date)}</span>{key === todayKey && <BadgeCheck size={13} className="text-emerald-700 dark:text-champagne" />}</div></td>{PRAYER_ORDER.map((name) => <td key={name} className="table-cell font-semibold tabular-nums">{displayClock(timings[name].azaan).replace(" ", "")}</td>)}</tr>)}</tbody></table></div></section>;
}

export function ExpandableSection({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return <div className="border-b last:border-b-0"><button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between py-4 text-left text-sm font-bold" aria-expanded={open}>{title}<Navigation size={14} className={cn("transition", open ? "rotate-90" : "rotate-0")} /></button>{open && <div className="pb-5">{children}</div>}</div>;
}
