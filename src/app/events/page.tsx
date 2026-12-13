import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock3, Globe2, MapPin } from "lucide-react";
import { getGlobalEvents, getMosqueEvents, getMosques } from "@/lib/server-data";
import type { GlobalEvent, MosqueEvent } from "@/lib/types";
import { EmptyState, SectionHeading } from "@/components/notices";
import { AddToCalendar } from "@/components/add-to-calendar";
import { displayClock } from "@/lib/prayer";
import { AdSlot } from "@/components/ad-slot";

export const revalidate = 60;

export const metadata: Metadata = { title: "Community Events", description: "Mosque programmes and city-wide community events in Moradabad." };

export default async function EventsPage() {
  const [mosques, mosqueEvents, globalEvents] = await Promise.all([getMosques(), getMosqueEvents(), getGlobalEvents()]);
  return <div className="page-shell pb-4 pt-7 sm:pt-10">
    <div className="max-w-3xl">
      <p className="eyebrow">Community calendar</p>
      <h1 className="mt-2 font-display text-[36px] font-bold leading-[1.08] tracking-[-.05em] sm:text-5xl">Gatherings that bring us together.</h1>
      <p className="mt-4 max-w-2xl text-[16px] leading-7 text-slate-500">Mosque programmes and city-wide events are listed separately, so you always know who is organising.</p>
    </div>
    <div className="segmented-control mt-6">
      <a href="#mosque-events" className="inline-flex min-h-10 items-center px-4">Mosque events</a>
      <a href="#city-events" className="inline-flex min-h-10 items-center gap-1.5 px-4"><Globe2 size={15} />City events</a>
    </div>

    <section id="mosque-events" className="mt-10 scroll-mt-28 sm:mt-14">
      <SectionHeading eyebrow="At your local mosque" title="Mosque events" description="Published by verified Mosque Managers and visible only on their assigned mosque’s records." />
      {mosqueEvents.length ? <div className="grid gap-4 md:grid-cols-2">{mosqueEvents.map((event) => { const mosque = mosques.find((item) => item.id === event.mosqueId); return <EventArticle key={event.id} event={event} organiser={mosque?.name ?? "Verified mosque"} mosqueId={mosque?.id} />; })}</div> : <EmptyState title="No mosque events yet" description="Verified mosques have not published an upcoming programme." />}
    </section>

    <section id="city-events" className="mt-12 scroll-mt-28 sm:mt-16">
      <SectionHeading eyebrow="Across Moradabad" title="City events" description="City-level programmes published by the Masjid Connect team. These are not attached to an individual mosque." />
      {globalEvents.length ? <div className="grid gap-4 md:grid-cols-2">{globalEvents.map((event) => <EventArticle key={event.id} event={event} organiser="Masjid Connect Moradabad" global />)}</div> : <EmptyState title="No city events yet" description="City-wide programmes will appear here when they are published." />}
    </section>

    <section className="mt-12"><AdSlot slot="events-bottom" /></section>
  </div>;
}

function EventArticle({ event, organiser, mosqueId, global = false }: { event: MosqueEvent | GlobalEvent; organiser: string; mosqueId?: string; global?: boolean }) {
  const date = new Date(`${event.date}T12:00:00`);
  return <article className="solid-card overflow-hidden rounded-[24px]"><div className="h-1 bg-gradient-to-r from-emerald-800 via-champagne to-champagne-light" /><div className="p-5 sm:p-6"><div className="flex items-start gap-4"><div className="flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-[20px] bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950"><span className="text-[24px] font-bold leading-none">{date.getDate()}</span><span className="mt-1.5 text-[11px] font-bold uppercase tracking-widest">{new Intl.DateTimeFormat("en", { month: "short" }).format(date)}</span></div><div className="min-w-0"><span className="pill">{global ? <Globe2 size={13} /> : <MapPin size={13} />}{global ? "City-wide" : "Mosque event"}</span><h3 className="mt-3 font-display text-[20px] font-bold leading-tight tracking-[-.025em]">{event.title}</h3><p className="mt-1 text-[13px] font-semibold text-champagne-dark dark:text-champagne">{organiser}</p></div></div><p className="mt-5 text-[15px] leading-7 text-slate-500">{event.description}</p><div className="mt-5 space-y-2.5 border-t pt-4 text-[14px] text-slate-500"><p className="flex items-center gap-2.5"><Clock3 size={16} />{displayClock(event.startTime)}{event.endTime ? ` – ${displayClock(event.endTime)}` : ""} · {new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(date)}</p><p className="flex items-center gap-2.5"><MapPin size={16} />{event.venue}</p></div><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><AddToCalendar title={event.title} description={event.description} date={event.date} startTime={event.startTime} endTime={event.endTime} venue={event.venue} />{mosqueId && <Link href={`/mosques/${mosqueId}`} className="inline-flex min-h-11 items-center text-[14px] font-bold text-emerald-800 dark:text-champagne">Mosque profile →</Link>}</div></div></article>;
}
