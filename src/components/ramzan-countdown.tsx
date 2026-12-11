"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, MoonStar } from "lucide-react";

export const RAMZAN_EXPECTED_START = "2027-02-18T00:00:00+05:30";

function remaining(target: number, now: number) {
  const total = Math.max(0, target - now);
  const days = Math.floor(total / 86_400_000);
  const hours = Math.floor((total % 86_400_000) / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  return { total, days, hours, minutes, seconds };
}

/**
 * A client-side countdown to the expected first fast. It is explicitly
 * labelled as an astronomical planning estimate, never a moon-sighting claim.
 */
export function RamzanCountdown() {
  const target = useMemo(() => new Date(RAMZAN_EXPECTED_START).getTime(), []);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const time = now == null ? null : remaining(target, now);
  const arrived = time?.total === 0;
  const values = [
    { label: "Days", value: time?.days },
    { label: "Hours", value: time?.hours },
    { label: "Minutes", value: time?.minutes },
    { label: "Seconds", value: time?.seconds },
  ];

  return <section className="relative overflow-hidden rounded-[30px] border border-champagne/30 bg-emerald-950 p-5 text-white shadow-[0_24px_80px_rgba(6,45,34,.16)] sm:p-7" aria-labelledby="ramzan-countdown-title">
    <div className="geo-pattern pointer-events-none absolute inset-0 opacity-60" />
    <div className="relative">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-champagne/15 text-champagne"><MoonStar size={21} /></span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-champagne">Planning countdown</p>
            <h2 id="ramzan-countdown-title" className="mt-0.5 font-display text-[21px] font-bold tracking-[-.03em]">
              {arrived ? "The blessed month is here" : "Towards the first fast"}
            </h2>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-[10px] font-semibold text-white/65">
          <CalendarDays size={12} />Expected 18 Feb 2027
        </span>
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2 sm:gap-3" aria-live="off">
        {values.map(({ label, value }) => <div key={label} className="rounded-[18px] border border-white/10 bg-white/[.07] px-2 py-4 text-center backdrop-blur-xl sm:rounded-[22px] sm:py-5">
          <span className="block font-display text-[26px] font-bold leading-none tabular-nums sm:text-[38px]">{value == null ? "—" : String(value).padStart(2, "0")}</span>
          <span className="mt-2 block text-[9px] font-bold uppercase tracking-[.13em] text-white/50 sm:text-[10px]">{label}</span>
        </div>)}
      </div>
      <p className="sr-only" aria-live="polite">{time ? `${time.days} days, ${time.hours} hours and ${time.minutes} minutes until the expected first fast.` : "Loading countdown."}</p>
      <p className="mt-4 text-[12px] leading-6 text-white/55">Expected, not confirmed: Ramzan begins according to the local moon-sighting announcement. The countdown uses 18 February 2027 only as a respectful planning estimate.</p>
    </div>
  </section>;
}
