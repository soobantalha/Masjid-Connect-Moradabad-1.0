"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LayoutGrid, LocateFixed, Map, Search, SlidersHorizontal } from "lucide-react";
import type { Mosque } from "@/lib/types";
import { MosqueCard } from "@/components/mosque-card";
import { MosqueMap } from "@/components/mosque-map";
import { EmptyState, EnvironmentNotice } from "@/components/notices";
import { usePreferences } from "@/lib/preferences";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type DirectoryClientProps = {
  mosques: Mosque[];
  variant?: "directory" | "explore";
};

export default function DirectoryClient({ mosques, variant = "directory" }: DirectoryClientProps) {
  return <Suspense fallback={<div className="page-shell py-16"><div className="skeleton h-12 w-72" /><div className="skeleton mt-6 h-96 w-full" /></div>}><DirectoryExplorer mosques={mosques} variant={variant} /></Suspense>;
}

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = (value: number) => value * Math.PI / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function DirectoryExplorer({ mosques, variant }: { mosques: Mosque[]; variant: "directory" | "explore" }) {
  const params = useSearchParams();
  const { preferences } = usePreferences();
  const [query, setQuery] = useState("");
  const [locality, setLocality] = useState("all");
  const [view, setView] = useState<"list" | "map">("list");
  const [selectedId, setSelectedId] = useState<string>();
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    if (params.get("near") === "1") locate();
  }, [params]);

  const localities = useMemo(() => Array.from(new Set(mosques.map((m) => m.locality))).sort(), [mosques]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mosques.filter((m) => (locality === "all" || m.locality === locality) && (!q || `${m.name} ${m.address} ${m.locality}`.toLowerCase().includes(q))).map((m) => ({ mosque: m, distance: location && m.latitude && m.longitude ? distanceKm(location.lat, location.lng, m.latitude, m.longitude) : undefined })).sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));
  }, [query, locality, location, mosques]);

  function locate() {
    setLocationError("");
    if (!navigator.geolocation) return setLocationError("Location is not supported on this device.");
    navigator.geolocation.getCurrentPosition((position) => setLocation({ lat: position.coords.latitude, lng: position.coords.longitude }), () => setLocationError("Location permission was not granted. You can still browse by locality."), { enableHighAccuracy: false, timeout: 10000 });
  }

  return <>
    <EnvironmentNotice />
    <section className="page-shell pt-7 sm:pt-10"><div className="relative overflow-hidden rounded-[32px] bg-emerald-950 p-6 text-white shadow-[0_24px_65px_rgba(6,42,32,.18)] sm:p-8">
      <div className="geo-pattern absolute inset-0 opacity-50" />
      <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-champagne/15 blur-3xl" />
      <div className="relative">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-champagne">{variant === "explore" ? "Discover · Moradabad" : "Moradabad · Uttar Pradesh"}</p><h1 className="mt-2 font-display text-[38px] font-bold leading-[1.06] tracking-[-.05em] text-white sm:text-5xl">{variant === "explore" ? "Explore your community" : "Find your mosque"}</h1><p className="mt-3 max-w-xl text-[15px] leading-7 text-white/60">{variant === "explore" ? "Verified mosque profiles, local programmes and directions — all without an account." : "Search verified mosque records, compare today’s Jamaat times and get directions."}</p></div>{variant === "explore" && <div className="flex gap-2"><a href="/home" className="inline-flex min-h-11 items-center justify-center rounded-[14px] border border-white/15 bg-white/[.07] px-4 text-sm font-bold text-white hover:bg-white/[.12]">Today’s prayers</a><a href="/events" className="inline-flex min-h-11 items-center justify-center rounded-[14px] border border-white/15 bg-white/[.07] px-4 text-sm font-bold text-white hover:bg-white/[.12]">Events</a></div>}</div>
      <div className="relative mt-6 flex flex-wrap gap-2">
        <span className="rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-[12px] font-semibold text-white/70">{mosques.length} verified mosques</span>
        <span className="rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-[12px] font-semibold text-white/70">Azaan & Jamaat separate</span>
        <span className="rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-[12px] font-semibold text-white/70">Public contact where available</span>
      </div>
      </div>
    </div>
      <div className="glass-card relative mt-5 rounded-[24px] p-3 sm:p-4"><div className="flex flex-col gap-3 lg:flex-row"><label className="relative flex-1"><span className="sr-only">Search mosques</span><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} className="field !pl-11" placeholder={t(preferences.locale, "searchPlaceholder")} type="search" /></label><div className="flex gap-2"><label className="relative min-w-[160px] flex-1"><span className="sr-only">Filter by locality</span><SlidersHorizontal className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={15} /><select value={locality} onChange={(e) => setLocality(e.target.value)} className="field !pl-10"><option value="all">All localities</option>{localities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><button onClick={locate} className="secondary-button shrink-0 !px-4"><LocateFixed size={16} /><span className="hidden sm:inline">Near me</span></button><div className="flex rounded-[16px] border bg-white/60 p-1 dark:bg-white/5"><button onClick={() => setView("list")} className={cn("flex h-11 w-11 items-center justify-center rounded-[12px]", view === "list" && "bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950")} aria-label="List view" aria-pressed={view === "list"}><LayoutGrid size={16} /></button><button onClick={() => setView("map")} className={cn("flex h-11 w-11 items-center justify-center rounded-[12px]", view === "map" && "bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950")} aria-label="Map view" aria-pressed={view === "map"}><Map size={16} /></button></div></div></div>
      {locationError && <p className="mt-3 px-2 text-xs text-amber-700 dark:text-amber-200">{locationError}</p>}
    </div>
    <div className="mt-5 flex items-center justify-between text-[14px] text-slate-500"><p><strong className="text-emerald-950 dark:text-white">{filtered.length}</strong> verified mosques</p>{location && <button onClick={() => setLocation(null)} className="font-semibold text-emerald-800 underline dark:text-champagne">Clear distance sort</button>}</div>
    </section>
    <section className="page-shell mt-5">{filtered.length === 0 ? <EmptyState title={t(preferences.locale, "noResults")} description="Try another spelling or choose a different locality." /> : view === "map" ? <div className="grid gap-5 lg:grid-cols-[1.35fr_.65fr]"><MosqueMap mosques={filtered.map((item) => item.mosque)} selectedId={selectedId} onSelect={setSelectedId} className="h-[58vh] min-h-[420px] lg:h-[580px]" /><div className="space-y-3 overflow-y-auto lg:max-h-[580px]">{filtered.map(({ mosque, distance }) => <button key={mosque.id} onClick={() => setSelectedId(mosque.id)} className={cn("min-h-[72px] w-full rounded-[18px] border bg-white p-4 text-left transition hover:border-champagne dark:bg-white/5", selectedId === mosque.id && "border-champagne ring-2 ring-champagne/20")}><p className="font-bold">{mosque.name}</p><p className="mt-1 text-[13px] text-slate-500">{mosque.locality}{distance != null ? ` · ${distance.toFixed(1)} km` : ""}</p></button>)}</div></div> : <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{filtered.map(({ mosque, distance }) => <MosqueCard key={mosque.id} mosque={mosque} distance={distance} />)}</div>}</section>
  </>;
}
