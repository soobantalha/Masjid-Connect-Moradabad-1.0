"use client";

import { useEffect, useState } from "react";
import { Bell, CalendarDays, Clock3, MapPin, Navigation, Settings } from "lucide-react";
import { displayClock, formatCountdown, getNextCityNamaz, getNextPrayerForMode, PRAYER_ORDER, type PrayerFocus } from "@/lib/prayer";
import { PRAYER_LABELS, type DailyPrayers, type PrayerName } from "@/lib/types";
import { usePreferences } from "@/lib/preferences";
import { t, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function NextPrayerCard({
  timings,
  compact = false,
  variant = "mosque",
  locationLabel,
}: {
  timings: DailyPrayers;
  compact?: boolean;
  variant?: "mosque" | "city";
  locationLabel?: string;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [focus, setFocus] = useState<PrayerFocus>("next");
  const { preferences } = usePreferences();
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!now) return <div className={cn("glass-card animate-pulse rounded-[28px]", compact ? "h-44" : "min-h-[310px]")} />;
  const cityMode = variant === "city";
  const next = cityMode ? getNextCityNamaz(timings, now) : getNextPrayerForMode(timings, now, focus);
  const moradabadDay = (date: Date) => new Intl.DateTimeFormat("en-GB", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata",
  }).format(date);
  const nextDayLabel = next && moradabadDay(next.at) === moradabadDay(now) ? "Today" : "Tomorrow";
  const focusOptions: { id: PrayerFocus; label: string }[] = [
    { id: "next", label: "Next Namaz" },
    { id: "azaan", label: t(preferences.locale, "azaan") },
    { id: "jamaat", label: t(preferences.locale, "jamaat") },
  ];

  return (
    <div className={cn("relative overflow-hidden rounded-[28px] border border-white/10 bg-emerald-950 text-white shadow-[0_22px_58px_rgba(6,42,32,.18)]", compact ? "p-5" : "p-5 sm:p-7")}>
      <div className="geo-pattern absolute inset-0 opacity-60" />
      <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-champagne/10 blur-3xl" />
      <div className="absolute -bottom-24 -left-16 h-52 w-52 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.17em] text-champagne">
            {cityMode
              ? <CalendarDays size={15} aria-hidden="true" />
              : <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-champagne opacity-40" /><span className="relative inline-flex h-2 w-2 rounded-full bg-champagne" /></span>}
            {cityMode ? "Next Event · Moradabad Namaz" : focus === "next" ? t(preferences.locale, "nextPrayer") : focus === "azaan" ? t(preferences.locale, "nextAzaan") : t(preferences.locale, "nextJamaat")}
          </div>
          {!cityMode && <div className="flex rounded-[13px] border border-white/10 bg-white/[.07] p-1" role="group" aria-label="Prayer countdown focus">
            {focusOptions.map((option) => <button key={option.id} type="button" aria-pressed={focus === option.id} onClick={() => setFocus(option.id)} className={cn("min-h-[34px] rounded-[9px] px-2.5 py-1.5 text-[11px] font-bold transition", focus === option.id ? "bg-champagne text-emerald-950 shadow-sm" : "text-white/60 hover:text-white")}>{option.label}</button>)}
          </div>}
        </div>

        {next ? <div className={cn("mt-7 min-w-0", compact ? "" : "sm:mt-8")}>
          <div className="grid min-w-0 gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-[.12em] text-white/65">{cityMode ? `Next Namaz start time · ${nextDayLabel}` : next.isJamaat ? t(preferences.locale, "jamaat") : t(preferences.locale, "azaan")}</p>
              <h2 className={cn("mt-1 font-display font-bold leading-none tracking-[-.05em]", compact ? "text-[34px]" : "text-[42px] sm:text-[52px]")}>{PRAYER_LABELS[next.name][preferences.locale]}</h2>
              <p className="mt-3 text-[18px] font-bold tabular-nums text-champagne">{displayClock(next.isJamaat ? timings[next.name].jamaat : timings[next.name].azaan)}</p>
              {cityMode && <p className="mt-2 max-w-full break-words text-[12px] font-medium leading-5 text-white/60">Namaz start · {locationLabel ?? "Moradabad"} · calculated Azaan</p>}
            </div>
            <div className="min-w-0 rounded-[18px] border border-white/10 bg-white/[.065] px-4 py-3 sm:border-0 sm:bg-transparent sm:p-0 sm:text-right">
              <div className={cn("whitespace-nowrap font-display font-semibold leading-none tabular-nums tracking-[-.045em] text-champagne", compact ? "text-[26px]" : "text-[32px] sm:text-[38px]")} role="timer" aria-live="off">{formatCountdown(next.at.getTime() - now.getTime())}</div>
              <div className="mt-2 text-[10px] font-bold uppercase tracking-[.16em] text-white/50">Time remaining</div>
            </div>
          </div>
          <div className="mt-6 flex min-w-0 items-start gap-3 border-t border-white/10 pt-4 text-[12px] leading-5 text-white/55">
            <Clock3 size={14} className="mt-0.5 shrink-0 text-champagne" />
            <span className="min-w-0 break-words">{cityMode ? `Start time shown above · ${nextDayLabel} · ${locationLabel ?? "Moradabad"}` : "Live countdown · updates every second"}</span>
          </div>
        </div> : <div className="mt-8"><h2 className="font-display text-[28px] font-bold">No Jamaat published</h2><p className="mt-2 max-w-sm text-[14px] leading-6 text-white/60">This mosque has not published congregation times yet. Switch to Next Namaz or Azaan for its available schedule.</p></div>}
      </div>
    </div>
  );
}

export function PrayerTimesPanel({ timings, source, mosqueName, maghribAutomatic = false }: { timings: DailyPrayers; source: "mosque-verified" | "calculated-estimate"; mosqueName?: string; maghribAutomatic?: boolean }) {
  const { preferences } = usePreferences();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  const next = now ? getNextPrayerForMode(timings, now)?.name ?? null : null;
  const dateLocale = preferences.locale === "ar" ? "ar" : preferences.locale === "ur" ? "ur-IN" : "en-IN";
  return (
    <section className="solid-card overflow-hidden rounded-[26px]" aria-labelledby="today-prayers">
      <div className="flex flex-col gap-3 border-b bg-emerald-950/[.018] p-5 dark:bg-white/[.02] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div>
          <p className="eyebrow">Daily schedule</p>
          <h2 id="today-prayers" className="mt-1 font-display text-[22px] font-bold tracking-[-.03em]">{t(preferences.locale, "today")}</h2>
          <p className="mt-1 text-[13px] leading-5 text-slate-500">{mosqueName ? `${mosqueName} · ` : ""}{now ? new Intl.DateTimeFormat(dateLocale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now) : ""}</p>
        </div>
        <span className={cn("pill w-fit", source === "mosque-verified" ? "border-emerald-700/15 text-emerald-800 dark:text-emerald-200" : "border-amber-600/20 text-amber-800 dark:text-amber-200")}>
          <span className={cn("h-1.5 w-1.5 rounded-full", source === "mosque-verified" ? "bg-emerald-600" : "bg-amber-500")} />
          {source === "mosque-verified" ? "Mosque published" : "Calculated estimate"}
        </span>
      </div>
      <div className="hidden grid-cols-[1.35fr_1fr_1fr] px-6 py-3 text-[11px] font-bold uppercase tracking-[.13em] text-slate-400 sm:grid"><span>Prayer</span><span>{t(preferences.locale, "azaan")}</span><span>{t(preferences.locale, "jamaat")}</span></div>
      <div className="divide-y">
        {PRAYER_ORDER.map((name) => <PrayerRow key={name} name={name} time={timings[name]} active={next === name} locale={preferences.locale} automatic={name === "maghrib" && maghribAutomatic} />)}
      </div>
      <div className="flex gap-2.5 bg-emerald-950/[.025] px-5 py-4 text-[13px] leading-6 text-slate-500 dark:bg-white/[.02] sm:px-6"><Clock3 size={16} className="mt-1 shrink-0 text-champagne-dark" /><p>{source === "mosque-verified" ? t(preferences.locale, "verifiedNotice") : t(preferences.locale, "calculatedNotice")}{maghribAutomatic ? " Maghrib Azaan is recalculated automatically for Moradabad each day; other published times stay unchanged." : ""}</p></div>
    </section>
  );
}

function PrayerRow({ name, time, active, locale, automatic = false }: { name: PrayerName; time: DailyPrayers[PrayerName]; active: boolean; locale: Locale; automatic?: boolean }) {
  return (
    <div className={cn("relative grid grid-cols-[1.15fr_1fr_1fr] items-center px-5 py-4 transition sm:grid-cols-[1.35fr_1fr_1fr] sm:px-6 sm:py-[18px]", active && "bg-champagne/[.09]")}>
      {active && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-champagne-dark dark:bg-champagne" />}
      <div className="flex items-center gap-3">
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", active ? "bg-champagne-dark ring-4 ring-champagne/20 dark:bg-champagne" : "bg-emerald-950/15 dark:bg-white/20")} />
        <div><div className="flex flex-wrap items-center gap-1.5"><span className="text-[15px] font-bold sm:text-[16px]">{PRAYER_LABELS[name][locale]}</span>{automatic && <span className="rounded-full bg-champagne/20 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne" title="Recalculated automatically for Moradabad every day">Auto daily</span>}</div><div className="mt-0.5 font-serif text-[13px] text-slate-400" dir="rtl">{PRAYER_LABELS[name].arabic}</div></div>
      </div>
      <div><span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden">Azaan</span><span className="text-[15px] font-semibold tabular-nums sm:text-[17px]">{displayClock(time.azaan)}</span></div>
      <div><span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden">Jamaat</span><span className={cn("text-[15px] font-bold tabular-nums sm:text-[17px]", time.jamaat ? "text-emerald-800 dark:text-champagne" : "text-slate-400")}>{displayClock(time.jamaat)}</span></div>
    </div>
  );
}

export function QuickActions() {
  const actions = [
    { href: "/mosques", icon: MapPin, label: "Find a mosque" },
    { href: "/mosques?near=1", icon: Navigation, label: "Near me" },
    { href: "/events", icon: Bell, label: "Events & notices" },
    { href: "/settings", icon: Settings, label: "Preferences" },
  ];
  return <div className="grid grid-cols-4 gap-2.5 sm:gap-3">{actions.map(({ href, icon: Icon, label }) => <a key={label} href={href} className="group flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-[20px] border bg-white/75 p-2.5 text-center shadow-sm transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md dark:bg-white/[.045] dark:hover:bg-white/[.07]"><span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-emerald-950/[.055] text-emerald-800 transition group-hover:bg-emerald-950 group-hover:text-champagne dark:bg-white/[.06] dark:text-champagne dark:group-hover:bg-champagne dark:group-hover:text-emerald-950"><Icon size={19} /></span><span className="text-[12px] font-semibold leading-[1.25] sm:text-[13px]">{label}</span></a>)}</div>;
}
