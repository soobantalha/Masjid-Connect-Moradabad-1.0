"use client";

import { useEffect, useState } from "react";
import { Bell, Clock3, MapPin, Navigation, Settings } from "lucide-react";
import { displayClock, formatCountdown, getNextPrayerForMode, PRAYER_ORDER, type PrayerFocus } from "@/lib/prayer";
import { PRAYER_LABELS, type DailyPrayers, type PrayerName } from "@/lib/types";
import { usePreferences } from "@/lib/preferences";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function NextPrayerCard({ timings, compact = false }: { timings: DailyPrayers; compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  const [focus, setFocus] = useState<PrayerFocus>("next");
  const { preferences } = usePreferences();
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!now) return <div className={cn("glass-card animate-pulse rounded-3xl", compact ? "h-36" : "h-64")} />;
  const next = getNextPrayerForMode(timings, now, focus);
  const focusOptions: { id: PrayerFocus; label: string }[] = [
    { id: "next", label: "Next event" },
    { id: "azaan", label: t(preferences.locale, "azaan") },
    { id: "jamaat", label: t(preferences.locale, "jamaat") },
  ];

  return (
    <div className={cn("relative overflow-hidden rounded-[28px] bg-emerald-950 text-white shadow-soft", compact ? "p-5" : "p-6 sm:p-8")}>
      <div className="geo-pattern absolute inset-0 opacity-60" />
      <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full border border-champagne/20" />
      <div className="absolute -right-8 -top-12 h-32 w-32 rounded-full bg-champagne/10 blur-2xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-champagne"><span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-champagne" />{focus === "next" ? t(preferences.locale, "nextPrayer") : focus === "azaan" ? "Next Azaan" : "Next Jamaat"}</div>
          <div className="flex rounded-full border border-white/10 bg-white/[.06] p-1" role="group" aria-label="Prayer countdown focus">
            {focusOptions.map((option) => <button key={option.id} type="button" aria-pressed={focus === option.id} onClick={() => setFocus(option.id)} className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold transition", focus === option.id ? "bg-champagne text-emerald-950 shadow-sm" : "text-white/55 hover:text-white")}>{option.label}</button>)}
          </div>
        </div>
        {next ? <div className="mt-4 flex items-center justify-between gap-5">
          <div>
            <h2 className={cn("font-display font-bold tracking-[-.04em]", compact ? "text-3xl" : "text-4xl sm:text-5xl")}>{PRAYER_LABELS[next.name][preferences.locale]}</h2>
            <p className="mt-1.5 text-xs text-white/60">{next.isJamaat ? t(preferences.locale, "jamaat") : t(preferences.locale, "azaan")} · {displayClock(next.isJamaat ? timings[next.name].jamaat : timings[next.name].azaan)}</p>
          </div>
          <div className="text-right">
            <div className={cn("font-display font-semibold tabular-nums tracking-[-.04em]", compact ? "text-xl" : "text-2xl sm:text-4xl")}>{formatCountdown(next.at.getTime() - now.getTime())}</div>
            <div className="mt-2 text-[10px] uppercase tracking-widest text-white/45">remaining</div>
          </div>
        </div> : <div className="mt-7"><h2 className="font-display text-2xl font-bold">No Jamaat published</h2><p className="mt-2 max-w-sm text-xs leading-5 text-white/55">This mosque has not published congregation times yet. Switch to Next event or Azaan for its available schedule.</p></div>}
      </div>
    </div>
  );
}

export function PrayerTimesPanel({ timings, source, mosqueName }: { timings: DailyPrayers; source: "mosque-verified" | "calculated-estimate"; mosqueName?: string }) {
  const { preferences } = usePreferences();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  const next = now ? getNextPrayerForMode(timings, now)?.name ?? null : null;
  return (
    <section className="solid-card overflow-hidden rounded-[28px]" aria-labelledby="today-prayers">
      <div className="flex flex-col gap-3 border-b bg-white/50 p-5 dark:bg-white/[.02] sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-6">
        <div><p className="eyebrow">Daily schedule</p><h2 id="today-prayers" className="mt-1 font-display text-xl font-bold tracking-tight">{t(preferences.locale, "today")}</h2><p className="mt-1 text-xs text-slate-500">{mosqueName ? `${mosqueName} · ` : ""}{now ? new Intl.DateTimeFormat(preferences.locale === "ur" ? "ur-PK" : preferences.locale === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now) : ""}</p></div>
        <span className={cn("pill w-fit", source === "mosque-verified" ? "border-emerald-700/15 text-emerald-800 dark:text-emerald-200" : "border-amber-600/20 text-amber-800 dark:text-amber-200")}><span className={cn("h-1.5 w-1.5 rounded-full", source === "mosque-verified" ? "bg-emerald-600" : "bg-amber-500")} />{source === "mosque-verified" ? "Mosque published" : "Calculated estimate"}</span>
      </div>
      <div className="hidden grid-cols-[1.4fr_1fr_1fr] px-7 py-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400 sm:grid"><span>Prayer</span><span>{t(preferences.locale, "azaan")}</span><span>{t(preferences.locale, "jamaat")}</span></div>
      <div className="divide-y">
        {PRAYER_ORDER.map((name) => <PrayerRow key={name} name={name} time={timings[name]} active={next === name} locale={preferences.locale} />)}
      </div>
      <div className="flex gap-2.5 bg-emerald-950/[.025] px-5 py-4 text-[11px] leading-5 text-slate-500 dark:bg-white/[.02] sm:px-7"><Clock3 size={14} className="mt-0.5 shrink-0 text-champagne-dark" /><p>{source === "mosque-verified" ? t(preferences.locale, "verifiedNotice") : t(preferences.locale, "calculatedNotice")}</p></div>
    </section>
  );
}

function PrayerRow({ name, time, active, locale }: { name: PrayerName; time: DailyPrayers[PrayerName]; active: boolean; locale: "en" | "hi" | "ur" }) {
  return (
    <div className={cn("grid grid-cols-[1.15fr_1fr_1fr] items-center px-5 py-4 transition sm:grid-cols-[1.4fr_1fr_1fr] sm:px-7 sm:py-5", active && "bg-champagne/10") }>
      <div className="flex items-center gap-3"><span className={cn("h-2 w-2 rounded-full", active ? "bg-champagne-dark ring-4 ring-champagne/20" : "bg-emerald-950/15 dark:bg-white/20")} /><div><div className="text-sm font-bold sm:text-[15px]">{PRAYER_LABELS[name][locale]}</div><div className="mt-0.5 font-serif text-[10px] text-slate-400">{PRAYER_LABELS[name].arabic}</div></div></div>
      <div><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden">Azaan</span><span className="text-sm font-semibold tabular-nums sm:text-base">{displayClock(time.azaan)}</span></div>
      <div><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden">Jamaat</span><span className={cn("text-sm font-bold tabular-nums sm:text-base", time.jamaat ? "text-emerald-800 dark:text-champagne" : "text-slate-400")}>{displayClock(time.jamaat)}</span></div>
    </div>
  );
}

export function QuickActions() {
  const actions = [
    { href: "/mosques", icon: MapPin, label: "Find a mosque" },
    { href: "/settings", icon: Settings, label: "Preferences" },
    { href: "/events", icon: Bell, label: "Events & notices" },
    { href: "/mosques?near=1", icon: Navigation, label: "Near me" },
  ];
  return <div className="grid grid-cols-4 gap-2 sm:gap-3">{actions.map(({ href, icon: Icon, label }) => <a key={label} href={href} className="glass-card group flex flex-col items-center gap-2.5 rounded-2xl p-3 text-center transition hover:-translate-y-1 hover:shadow-soft sm:p-4"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-950/5 text-emerald-800 group-hover:bg-emerald-950 group-hover:text-champagne dark:bg-white/5 dark:text-champagne dark:group-hover:bg-champagne dark:group-hover:text-emerald-950"><Icon size={17} /></span><span className="text-[10px] font-semibold leading-4 sm:text-xs">{label}</span></a>)}</div>;
}
