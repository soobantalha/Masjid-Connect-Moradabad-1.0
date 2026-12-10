import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock3, Globe2, MapPin } from "lucide-react";
import { getGlobalEvents, getMosqueEvents, getMosques } from "@/lib/server-data";
import type { GlobalEvent, Mosque, MosqueEvent } from "@/lib/types";
import { SectionHeading } from "@/components/notices";
import { AddToCalendar } from "@/components/add-to-calendar";
import { AdSlot } from "@/components/ad-slot";

export const revalidate = 60;

export const metadata: Metadata = { title: "Community Events", description: "Mosque programmes and city-wide community events in Moradabad." };

export default async function EventsPage() {
  const [mosques, mosqueEvents, globalEvents] = await Promise.all([getMosques(), getMosqueEvents(), getGlobalEvents()]);
  return <div className="page-shell pt-10 sm:pt-14">
    <div className="max-w-3xl"><p className="eyebrow">Community calendar</p><h1 className="mt-3 font-display text-4xl font-bold tracking-[-.05em] sm:text-5xl">Gatherings that bring us together.</h1><p className="mt-4 text-base leading-7 text-slate-500">Mosque programmes and city-wide events are listed separately, so you always know who is organising.</p></div>
    <div className="mt-8 flex gap-2"><a href="#mosque-events" className="secondary-button !min-h-10 !px-4 !text-xs">Mosque events</a><a href="#city-events" className="secondary-button !min-h-10 !px-4 !text-xs"><Globe2 size={14} />City events</a></div>
    <section id="mosque-events" className="mt-14 scroll-mt-28"><SectionHeading eyebrow="At your local mosque" title="Mosque events" description="Published by verified Mosque Managers and visible only on their assigned mosque’s records." /><div className="grid gap-5 md:grid-cols-2">{mosqueEvents.map((event) => { const mosque = mosques.find((item) => item.id === event.mosqueId); return <EventArticle key={event.id} event={event} organiser={mosque?.name ?? "Verified mosque"} mosqueId={mosque?.id} />; })}</div></section>
    <section id="city-events" className="mt-16 scroll-mt-28"><SectionHeading eyebrow="Across Moradabad" title="Global city events" description="City-level programmes published only by Sooban Talha Technologies. These are not attached to an individual mosque." /><div className="grid gap-5 md:grid-cols-2">{globalEvents.map((event) => <EventArticle key={event.id} event={event} organiser="Masjid Connect Moradabad" global />)}</div></section>
    <section className="mt-12"><AdSlot slot="events-bottom" /></section>
  </div>;
}

function EventArticle({ event, organiser, mosqueId, global = false }: { event: MosqueEvent | GlobalEvent; organiser: string; mosqueId?: string; global?: boolean }) {
  const date = new Date(`${event.date}T12:00:00`);
  return <article className="solid-card overflow-hidden rounded-[28px]"><div className="h-1.5 bg-gradient-to-r from-emerald-800 via-champagne to-champagne-light" /><div className="p-6"><div className="flex items-start gap-5"><div className="flex h-[70px] w-[70px] shrink-0 flex-col items-center justify-center rounded-[22px] bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950"><span className="text-2xl font-bold leading-none">{date.getDate()}</span><span className="mt-1.5 text-[10px] font-bold uppercase tracking-widest">{new Intl.DateTimeFormat("en", { month: "short" }).format(date)}</span></div><div className="min-w-0"><span className="pill">{global ? <Globe2 size={11} /> : <MapPin size={11} />}{global ? "City-wide" : "Mosque event"}</span><h3 className="mt-3 font-display text-xl font-bold leading-tight tracking-tight">{event.title}</h3><p className="mt-1 text-xs font-medium text-champagne-dark dark:text-champagne">{organiser}</p></div></div><p className="mt-5 text-sm leading-6 text-slate-500">{event.description}</p><div className="mt-5 space-y-2 border-t pt-4 text-xs text-slate-500"><p className="flex items-center gap-2"><Clock3 size={14} />{event.startTime}{event.endTime ? ` – ${event.endTime}` : ""} · {new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(date)}</p><p className="flex items-center gap-2"><MapPin size={14} />{event.venue}</p></div><div className="mt-5 flex items-center justify-between"><AddToCalendar title={event.title} description={event.description} date={event.date} startTime={event.startTime} endTime={event.endTime} venue={event.venue} />{mosqueId && <Link href={`/mosques/${mosqueId}`} className="text-xs font-bold text-emerald-800 dark:text-champagne">Mosque profile →</Link>}</div></div></article>;
}
