"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, Clock3, Heart, MapPin, Navigation, Phone, Share2 } from "lucide-react";
import type { Mosque } from "@/lib/types";
import { mapsUrl } from "@/lib/data";
import { usePreferences } from "@/lib/preferences";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { OFFICIAL_PUBLIC_CONTACT_LABEL } from "@/lib/site";

export function MosqueCard({ mosque, distance, featured = false }: { mosque: Mosque; distance?: number; featured?: boolean }) {
  const { preferences, toggleFavourite } = usePreferences();
  const favourite = preferences.favouriteMosqueId === mosque.id;
  const initials = mosque.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "M";
  return (
    <article className={cn("solid-card group relative flex h-full flex-col overflow-hidden rounded-[30px] border-emerald-950/10 p-0 shadow-[0_18px_50px_rgba(6,42,32,.1)] transition duration-300 hover:-translate-y-1 hover:border-champagne/70 hover:shadow-[0_28px_70px_rgba(6,42,32,.2)] dark:border-white/10", featured && "ring-2 ring-champagne/45")}>
      <div className="relative overflow-hidden bg-[#07271d] px-5 pb-5 pt-5 text-white">
        <div className="geo-pattern pointer-events-none absolute inset-0 opacity-55" />
        <div className="pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full bg-champagne/20 blur-3xl transition group-hover:bg-champagne/30" />
        <div className="relative flex items-start justify-between gap-3">
          <Link href={`/mosques/${mosque.id}`} className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-[19px] border border-champagne/40 bg-champagne font-display text-[20px] font-bold tracking-[-.04em] text-emerald-950 shadow-[0_12px_32px_rgba(215,187,122,.2)] transition group-hover:scale-[1.03] group-hover:bg-champagne-light" aria-label={`View ${mosque.name}`}>{initials}</Link>
          <button onClick={() => toggleFavourite(mosque.id)} className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[.08] text-white transition hover:border-champagne/60 hover:bg-white/[.14] active:scale-95", favourite && "!border-rose-300/60 !bg-rose-400/20 !text-rose-200")} aria-label={favourite ? "Remove favourite" : "Save favourite"} aria-pressed={favourite}><Heart size={18} fill={favourite ? "currentColor" : "none"} /></button>
        </div>
        <div className="relative mt-5">
          <div className="flex flex-wrap items-center gap-2">
            {mosque.verified && <span className="inline-flex items-center gap-1.5 rounded-full border border-champagne/30 bg-champagne/15 px-2.5 py-1 text-[11px] font-bold text-champagne"><BadgeCheck size={13} />Verified mosque</span>}
            {distance != null && <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[.08] px-2.5 py-1 text-[11px] font-semibold text-white/80"><Navigation size={12} />{distance.toFixed(1)} km</span>}
          </div>
          <h3 className="mt-3 line-clamp-2 font-display text-[22px] font-bold leading-[1.15] tracking-[-.035em] text-white"><Link href={`/mosques/${mosque.id}`} className="transition hover:text-champagne">{mosque.name}</Link></h3>
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-white/65"><MapPin size={13} className="shrink-0 text-champagne" />{mosque.locality}, {mosque.city}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="line-clamp-2 min-h-11 text-[14px] leading-[1.65] text-slate-600 dark:text-slate-300">{mosque.address}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="pill"><Clock3 size={13} />Azaan & Jamaat</span>
          {mosque.facilities?.slice(0, 1).map((facility) => <span key={facility} className="pill">{facility}</span>)}
        </div>

        {mosque.publicContactPhone && <a href={`tel:${mosque.publicContactPhone.replace(/[^+\d]+/g, "")}`} className="relative mt-4 flex items-center gap-3 overflow-hidden rounded-[20px] border border-champagne/40 bg-[#07271d] px-4 py-4 text-white shadow-[0_12px_30px_rgba(6,42,32,.12)] transition hover:-translate-y-0.5 hover:border-champagne hover:bg-[#0b3528]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-champagne text-emerald-950"><Phone size={18} /></span>
          <span className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-[.11em] text-champagne">{OFFICIAL_PUBLIC_CONTACT_LABEL}</span>
            <span className="mt-0.5 block truncate text-[14px] font-bold text-white">{mosque.publicContactName || "Mosque office"}</span>
            <span className="mt-0.5 block text-[14px] font-semibold tabular-nums text-champagne-light">{mosque.publicContactPhone}</span>
          </span>
        </a>}

        <div className="relative mt-5 grid grid-cols-[1fr_auto] gap-2.5 border-t pt-5">
          <Link href={`/mosques/${mosque.id}`} className="primary-button !min-h-[50px] !rounded-[16px] !px-4 !py-2.5 !text-[14px]">{t(preferences.locale, "viewTimings")}<ArrowRight size={16} /></Link>
          <a href={mapsUrl(mosque)} target="_blank" rel="noreferrer" className="secondary-button !min-h-[50px] !rounded-[16px] !px-4 !py-2.5 !text-[14px]"><Navigation size={16} /><span className="hidden min-[380px]:inline">{t(preferences.locale, "directions")}</span></a>
        </div>
      </div>
    </article>
  );
}

export function FavouriteButton({ mosqueId, full = false }: { mosqueId: string; full?: boolean }) {
  const { preferences, toggleFavourite } = usePreferences();
  const active = preferences.favouriteMosqueId === mosqueId;
  return <button onClick={() => toggleFavourite(mosqueId)} className={cn(full ? "secondary-button w-full" : "icon-button", active && "!border-champagne !bg-champagne/15 !text-champagne-dark")} aria-pressed={active}><Heart size={18} fill={active ? "currentColor" : "none"} />{full && (active ? "Saved as favourite" : "Set as favourite")}</button>;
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
  return <span className="relative inline-flex"><button className="icon-button" onClick={share} aria-label={`Share ${name}`}><Share2 size={18} /></button>{feedback && <span className="absolute -bottom-10 right-0 z-20 whitespace-nowrap rounded-full bg-emerald-950 px-3 py-2 text-[12px] font-semibold text-white shadow-lg dark:bg-champagne dark:text-emerald-950" role="status">{feedback}</span>}</span>;
}

export function BackToDirectory() {
  return <Link href="/mosques" className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={17} />Back to directory</Link>;
}
