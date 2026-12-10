"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, Clock3, Heart, MapPin, Navigation, Share2 } from "lucide-react";
import type { Mosque } from "@/lib/types";
import { mapsUrl } from "@/lib/data";
import { usePreferences } from "@/lib/preferences";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function MosqueCard({ mosque, distance, featured = false }: { mosque: Mosque; distance?: number; featured?: boolean }) {
  const { preferences, toggleFavourite } = usePreferences();
  const favourite = preferences.favouriteMosqueId === mosque.id;
  return (
    <article className={cn("solid-card group relative overflow-hidden rounded-[26px] p-5 transition duration-300 hover:-translate-y-1 hover:shadow-glass sm:p-6", featured && "border-champagne/60 bg-gradient-to-br from-white to-champagne/10 dark:from-[#103229] dark:to-champagne/5")}>
      <Link href={`/mosques/${mosque.id}`} className="absolute inset-0 z-0 rounded-[26px] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700" aria-label={`View ${mosque.name} details`} />
      <div className="pointer-events-none relative z-[1] flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-950 text-champagne shadow-sm dark:bg-champagne dark:text-emerald-950"><MapPin size={20} /></div>
          <div className="min-w-0"><div className="flex items-center gap-1.5"><h3 className="truncate font-display text-base font-bold tracking-tight sm:text-lg">{mosque.name}</h3>{mosque.verified && <BadgeCheck size={16} className="shrink-0 fill-emerald-700 text-white dark:fill-champagne dark:text-emerald-950" aria-label="Verified" />}</div><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{mosque.locality}, {mosque.city}</p></div>
        </div>
        <button onClick={() => toggleFavourite(mosque.id)} className={cn("icon-button pointer-events-auto relative z-10 !h-9 !w-9 shrink-0", favourite && "!border-rose-200 !bg-rose-50 !text-rose-600 dark:!bg-rose-400/10")} aria-label={favourite ? "Remove favourite" : "Save favourite"} aria-pressed={favourite}><Heart size={16} fill={favourite ? "currentColor" : "none"} /></button>
      </div>
      <p className="mt-5 line-clamp-2 min-h-10 text-sm leading-5 text-slate-600 dark:text-slate-300">{mosque.address}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] font-medium text-slate-500"><span className="pill"><Clock3 size={11} />Azaan & Jamaat schedule</span>{distance != null && <span className="pill"><Navigation size={11} />{distance.toFixed(1)} km</span>}</div>
      <div className="relative z-10 mt-5 flex items-center gap-2 border-t pt-4"><Link href={`/mosques/${mosque.id}`} className="primary-button !min-h-10 flex-1 !px-4 !py-2 !text-xs">{t(preferences.locale, "viewTimings")}<ArrowRight size={14} /></Link><a href={mapsUrl(mosque)} target="_blank" rel="noreferrer" className="secondary-button !min-h-10 !px-4 !py-2 !text-xs"><Navigation size={14} />{t(preferences.locale, "directions")}</a></div>
    </article>
  );
}

export function FavouriteButton({ mosqueId, full = false }: { mosqueId: string; full?: boolean }) {
  const { preferences, toggleFavourite } = usePreferences();
  const active = preferences.favouriteMosqueId === mosqueId;
  return <button onClick={() => toggleFavourite(mosqueId)} className={cn(full ? "secondary-button w-full" : "icon-button", active && "!border-champagne !bg-champagne/15 !text-champagne-dark")} aria-pressed={active}><Heart size={17} fill={active ? "currentColor" : "none"} />{full && (active ? "Saved as favourite" : "Set as favourite")}</button>;
}

export async function shareMosque(name: string, id: string) {
  const url = `${location.origin}/mosques/${id}`;
  if (navigator.share) {
    await navigator.share({ title: name, text: `${name} prayer and Jamaat timings`, url });
    return "shared" as const;
  }
  await navigator.clipboard.writeText(url);
  return "copied" as const;
}

export function ShareButton({ name, id }: { name: string; id: string }) {
  const [feedback, setFeedback] = useState("");
  async function share() {
    try {
      const result = await shareMosque(name, id);
      setFeedback(result === "copied" ? "Link copied" : "Shared");
      window.setTimeout(() => setFeedback(""), 2200);
    } catch {
      setFeedback("Sharing unavailable");
      window.setTimeout(() => setFeedback(""), 2200);
    }
  }
  return <span className="relative inline-flex"><button className="icon-button" onClick={share} aria-label={`Share ${name}`}><Share2 size={17} /></button>{feedback && <span className="absolute -bottom-9 right-0 z-20 whitespace-nowrap rounded-full bg-emerald-950 px-3 py-1.5 text-[10px] font-semibold text-white shadow-lg dark:bg-champagne dark:text-emerald-950" role="status">{feedback}</span>}</span>;
}

export function BackToDirectory() {
  return <Link href="/mosques" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={14} />Back to directory</Link>;
}
