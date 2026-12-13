"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, CircleAlert, Heart, Sparkles } from "lucide-react";
import { PrayerTimesPanel } from "@/components/prayer";
import { SectionHeading } from "@/components/notices";
import { usePreferences } from "@/lib/preferences";
import { scheduleTimingIssues, selectBestSchedule, type MosqueScheduleChoice } from "@/lib/prayer";
import type { Mosque, PrayerSchedule } from "@/lib/types";

export interface ScheduleChoice extends MosqueScheduleChoice {
  mosque: Mosque;
  schedule: PrayerSchedule;
}

/**
 * The server supplies public schedule choices. The visitor's favourite is
 * deliberately resolved in the browser from local preferences; when none is
 * saved, the best verified/fresh/complete mosque schedule is used.
 */
export function PersonalizedPrayerSchedule({ choices }: { choices: ScheduleChoice[] }) {
  const { preferences, ready } = usePreferences();
  const best = useMemo(() => selectBestSchedule(choices), [choices]);
  const favourite = ready && preferences.favouriteMosqueId
    ? choices.find((choice) => choice.mosque.id === preferences.favouriteMosqueId)
    : undefined;
  const selected = favourite ?? best;
  if (!ready) {
    return <section id="daily-schedule" className="page-shell mt-12 scroll-mt-24 sm:mt-16" aria-busy="true">
      <div className="skeleton h-[430px] rounded-[28px]" />
    </section>;
  }
  if (!selected) return null;

  const usingFavourite = Boolean(favourite);
  const timingIssues = scheduleTimingIssues(selected.schedule.timings);
  const sourceLabel = selected.schedule.source === "mosque-verified"
    ? "Mosque-published timings"
    : "Calculated city estimate";

  return (
    <section id="daily-schedule" className="page-shell mt-12 scroll-mt-24 sm:mt-16">
      <SectionHeading
        eyebrow="Your daily companion"
        title="Today’s prayer times"
        description={usingFavourite
          ? "Your favourite mosque. Azaan and Jamaat are shown separately."
          : "Best available schedule, selected using verification, completeness and freshness."}
        action={<Link href={`/mosques/${selected.mosque.id}`} className="secondary-button hidden !min-h-11 !px-4 !text-sm sm:inline-flex">View mosque profile<ArrowRight size={16} /></Link>}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.16fr)_minmax(310px,.84fr)]">
        <PrayerTimesPanel
          key={selected.mosque.id}
          timings={selected.schedule.timings}
          source={selected.schedule.source}
          mosqueName={selected.mosque.name}
          maghribAutomatic={selected.schedule.maghribAutomatic}
        />
        <aside className="space-y-5">
          <div className="relative overflow-hidden rounded-[26px] bg-emerald-950 p-6 text-white shadow-[0_18px_48px_rgba(6,42,32,.16)]">
            <div className="geo-pattern absolute inset-0 opacity-50" />
            <div className="relative">
              <span className="flex h-12 w-12 items-center justify-center rounded-[17px] bg-champagne text-emerald-950">
                {usingFavourite ? <Heart size={21} fill="currentColor" /> : <Sparkles size={21} />}
              </span>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[.17em] text-champagne">
                {usingFavourite ? "Your favourite" : "Best available today"}
              </p>
              <h3 className="mt-2 font-display text-[23px] font-bold leading-tight tracking-[-.035em]">{selected.mosque.name}</h3>
              <p className="mt-2 text-[14px] leading-6 text-white/65">
                {usingFavourite
                  ? "This schedule follows the mosque saved on this device. Change it from any mosque profile."
                  : "No favourite is saved, so the most accurate available schedule is shown. Save a favourite to make this personal."}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[.07] px-3 py-1.5 text-[11px] font-semibold text-white/80">
                  <BadgeCheck size={13} className="text-champagne" />{sourceLabel}
                </span>
                <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[.07] px-3 py-1.5 text-[11px] font-semibold text-white/80">
                  {selected.mosque.locality}
                </span>
              </div>
              <Link href={`/mosques/${selected.mosque.id}`} className="mt-6 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-champagne hover:text-champagne-light">
                Open full mosque page<ArrowRight size={15} />
              </Link>
            </div>
          </div>
          {timingIssues > 0 && <div className="flex gap-3 rounded-[22px] border border-amber-500/30 bg-amber-50 p-5 text-amber-950 dark:border-amber-300/20 dark:bg-amber-400/10 dark:text-amber-100">
            <CircleAlert size={19} className="mt-0.5 shrink-0" />
            <div><p className="text-[14px] font-bold">Please confirm these times with the mosque.</p><p className="mt-1 text-[13px] leading-6 opacity-80">A published time looks unusual. Your favourite remains selected, but the mosque’s verified manager should review it.</p></div>
          </div>}
          <div className="solid-card rounded-[26px] p-5 sm:p-6">
            <p className="eyebrow">How selection works</p>
            <h3 className="mt-2 font-display text-[19px] font-bold">Clear, useful timings</h3>
            <ul className="mt-4 space-y-3 text-[14px] leading-6 text-slate-500">
              <li className="flex gap-2.5"><BadgeCheck size={16} className="mt-1 shrink-0 text-emerald-700 dark:text-champagne" />Your favourite always comes first when it is available.</li>
              <li className="flex gap-2.5"><BadgeCheck size={16} className="mt-1 shrink-0 text-emerald-700 dark:text-champagne" />Otherwise we rank mosque-published, complete and recently maintained schedules.</li>
              <li className="flex gap-2.5"><BadgeCheck size={16} className="mt-1 shrink-0 text-emerald-700 dark:text-champagne" />Calculated estimates are always labelled and never presented as mosque-verified.</li>
            </ul>
            <Link href="/mosques" className="mt-5 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">
              <ArrowLeft size={15} />Choose a favourite
            </Link>
          </div>
        </aside>
      </div>
    </section>
  );
}