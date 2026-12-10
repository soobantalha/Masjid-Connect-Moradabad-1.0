import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck, CalendarDays, Clock3, MapPin, Navigation, Phone, ShieldCheck } from "lucide-react";
import { mapsUrl } from "@/lib/data";
import { getAnnouncements, getMosque, getMosqueEvents, getMosques, getSchedule } from "@/lib/server-data";
import { displayClock } from "@/lib/prayer";
import type { MosqueEvent } from "@/lib/types";
import { BackToDirectory, FavouriteButton, ShareButton } from "@/components/mosque-card";
import { NextPrayerCard, PrayerTimesPanel } from "@/components/prayer";
import { MonthlyTimetable } from "@/components/monthly-timetable";
import { TimetableCache } from "@/components/offline-cache";
import { PrivacyNote, SectionHeading } from "@/components/notices";
import { AdSlot } from "@/components/ad-slot";
import { JsonLd } from "@/components/json-ld";
import { ManagerIdentityNote } from "@/components/manager-identity-note";
import { siteUrl } from "@/lib/env";

export const revalidate = 60;

export async function generateStaticParams() { const mosques = await getMosques(); return mosques.map((mosque) => ({ id: mosque.id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const mosque = await getMosque(id);
  if (!mosque) return { title: "Mosque not found", robots: { index: false, follow: false } };
  const description = `Prayer and Jamaat timings, address and announcements for ${mosque.name}, ${mosque.locality}, Moradabad.`;
  return {
    title: mosque.name,
    description,
    alternates: { canonical: `/mosques/${mosque.id}` },
    openGraph: { type: "website", title: mosque.name, description, url: `/mosques/${mosque.id}` },
  };
}

export default async function MosqueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [mosque, schedule, announcements, events] = await Promise.all([getMosque(id), getSchedule(id), getAnnouncements(id), getMosqueEvents(id)]);
  if (!mosque) notFound();
  const updated = schedule.updatedAt ? `Updated ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(schedule.updatedAt))}` : schedule.source === "mosque-verified" ? "Update time not recorded" : "Calculated city estimate";

  const mosqueJsonLd = {
    "@context": "https://schema.org",
    "@type": "Mosque",
    name: mosque.name,
    description: `Verified mosque profile for ${mosque.name} in ${mosque.locality}, Moradabad.`,
    url: new URL(`/mosques/${mosque.id}`, siteUrl).toString(),
    address: {
      "@type": "PostalAddress",
      streetAddress: mosque.address,
      addressLocality: mosque.locality,
      addressRegion: mosque.state,
      postalCode: mosque.postalCode,
      addressCountry: "IN",
    },
    ...(mosque.latitude != null && mosque.longitude != null ? { geo: { "@type": "GeoCoordinates", latitude: mosque.latitude, longitude: mosque.longitude } } : {}),
    ...(mosque.phone ? { telephone: mosque.phone } : {}),
  };

  return <div className="page-shell pb-6 pt-4 sm:pt-7">
    <JsonLd data={mosqueJsonLd} />
    <TimetableCache mosqueId={id} timings={schedule.timings} source={schedule.source} date={schedule.date} />
    <div className="flex items-center justify-between gap-4"><BackToDirectory /><div className="flex gap-2"><FavouriteButton mosqueId={id} /><ShareButton name={mosque.name} id={id} /></div></div>
    <ManagerIdentityNote mosqueId={id} />

    <section className="relative mt-4 overflow-hidden rounded-[28px] border bg-white p-5 shadow-sm dark:bg-[#0c211a] sm:p-8 lg:p-10">
      <div className="landing-aurora pointer-events-none absolute inset-0" />
      <div className="geo-pattern pointer-events-none absolute inset-0 opacity-40" />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pill border-emerald-700/15 bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"><BadgeCheck size={14} />Verified mosque</span>
          <span className="pill">ID · {mosque.id.toUpperCase()}</span>
        </div>
        <h1 className="mt-4 max-w-4xl font-display text-[36px] font-bold leading-[1.07] tracking-[-.05em] sm:text-5xl">{mosque.name}</h1>
        <p className="mt-4 flex max-w-2xl items-start gap-2 text-[15px] leading-7 text-slate-500"><MapPin size={18} className="mt-1 shrink-0 text-champagne-dark" />{mosque.address}, {mosque.locality}, {mosque.city}, {mosque.state} {mosque.postalCode}</p>
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          <a href={mapsUrl(mosque)} target="_blank" rel="noreferrer" className="primary-button !px-4"><Navigation size={17} />Directions</a>
          <Link href="#monthly" className="secondary-button !px-4"><CalendarDays size={17} />Timetable</Link>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-4 text-[13px] text-slate-500">
          <span className="flex items-center gap-1.5"><Clock3 size={15} />{updated}</span>
          {mosque.phone && <a href={`tel:${mosque.phone}`} className="flex min-h-9 items-center gap-1.5 font-semibold text-emerald-800 dark:text-champagne"><Phone size={15} />{mosque.phone}</a>}
        </div>
        {mosque.facilities && mosque.facilities.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{mosque.facilities.map((facility) => <span key={facility} className="pill">{facility}</span>)}</div>}
      </div>
    </section>

    <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.18fr)_minmax(300px,.82fr)]">
      <div className="space-y-5">
        <NextPrayerCard timings={schedule.timings} />
        <PrayerTimesPanel timings={schedule.timings} source={schedule.source} mosqueName={mosque.name} />
      </div>
      <aside className="space-y-5">
        <div className="solid-card rounded-[24px] p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"><BadgeCheck size={21} /></span><div><p className="eyebrow">At a glance</p><h2 className="font-display text-[20px] font-bold">Verified listing</h2></div></div>
          <dl className="mt-5 divide-y text-[15px]">
            <div className="flex items-center justify-between gap-4 py-3.5"><dt className="text-slate-500">Locality</dt><dd className="text-right font-semibold">{mosque.locality}</dd></div>
            <div className="flex items-center justify-between gap-4 py-3.5"><dt className="text-slate-500">Today’s Maghrib</dt><dd className="font-bold tabular-nums">{displayClock(schedule.timings.maghrib.jamaat)}</dd></div>
            <div className="flex items-center justify-between gap-4 py-3.5"><dt className="text-slate-500">Record status</dt><dd className="font-semibold text-emerald-700 dark:text-champagne">Active</dd></div>
          </dl>
        </div>
        <div className="solid-card rounded-[24px] p-5 sm:p-6">
          <ShieldCheck size={22} className="text-champagne-dark" />
          <h2 className="mt-3 font-display text-[20px] font-bold">Trusted mosque information</h2>
          <ul className="mt-4 space-y-3.5 text-[14px] leading-6 text-slate-500">
            <li className="flex gap-2.5"><BadgeCheck size={17} className="mt-1 shrink-0 text-emerald-700" />Identity and manager role are reviewed before access.</li>
            <li className="flex gap-2.5"><BadgeCheck size={17} className="mt-1 shrink-0 text-emerald-700" />Azaan and Jamaat stay separate from calculated estimates.</li>
            <li className="flex gap-2.5"><BadgeCheck size={17} className="mt-1 shrink-0 text-emerald-700" />Private contact records are never shown publicly.</li>
          </ul>
          <Link href="/about" className="mt-5 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">How verification works<ArrowRight size={15} /></Link>
        </div>
        <PrivacyNote />
      </aside>
    </section>

    {(mosque.imamName || mosque.mutawalliName || mosque.maktabAvailable || mosque.janazahAvailable || mosque.charpaiAvailable) && <section className="mt-12 sm:mt-16"><SectionHeading eyebrow="Community services" title="Facilities & leadership" description="Details supplied by the verified Mosque Manager or reviewing administrator." /><div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">{mosque.imamName && <ServiceCard label="Imam" value={mosque.imamName} />}{mosque.mutawalliName && <ServiceCard label="Mutawalli" value={mosque.mutawalliName} />}{mosque.maktabAvailable && <ServiceCard label="Maktab" value={mosque.maktabDetails || "Available"} />}{mosque.janazahAvailable && <ServiceCard label="Janazah" value="Facility available" />}{mosque.charpaiAvailable && <ServiceCard label="Charpai" value={mosque.charpaiCount ? `${mosque.charpaiCount} available` : "Available"} />}</div></section>}

    {announcements.length > 0 && <section className="mt-12 sm:mt-16"><SectionHeading eyebrow="From the mosque" title="Announcements" /><div className="grid gap-4 md:grid-cols-2">{announcements.map((announcement) => <article key={announcement.id} className="solid-card rounded-[24px] border-s-4 border-s-champagne p-5"><div className="flex items-center justify-between gap-3"><span className="pill">{announcement.priority}</span><time className="text-[13px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(announcement.publishedAt))}</time></div><h3 className="mt-4 font-display text-[19px] font-bold leading-snug">{announcement.title}</h3><p className="mt-2 whitespace-pre-wrap text-[15px] leading-7 text-slate-500">{announcement.body}</p></article>)}</div></section>}

    <section className="mt-12 sm:mt-16" id="monthly"><MonthlyTimetable verifiedToday={schedule.timings} /></section>

    {events.length > 0 && <section className="mt-12 sm:mt-16"><SectionHeading eyebrow="At this mosque" title="Upcoming events" action={<Link href="/events" className="text-[14px] font-bold text-emerald-800 dark:text-champagne">All city events →</Link>} /><div className="grid gap-4 md:grid-cols-2">{events.map((event) => <EventCard key={event.id} event={event} />)}</div></section>}

    <section className="mt-12"><AdSlot slot="mosque-profile-bottom" /></section>
  </div>;
}

function ServiceCard({ label, value }: { label: string; value: string }) {
  return <div className="solid-card rounded-[22px] p-5"><p className="text-[11px] font-bold uppercase tracking-[.15em] text-slate-400">{label}</p><p className="mt-2 text-[15px] font-semibold leading-6">{value}</p></div>;
}

function EventCard({ event }: { event: MosqueEvent }) {
  const date = new Date(`${event.date}T12:00:00`);
  return <article className="solid-card flex gap-4 rounded-[24px] p-5"><div className="flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-[20px] bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950"><span className="text-[23px] font-bold leading-none">{date.getDate()}</span><span className="mt-1 text-[11px] font-bold uppercase tracking-wider">{new Intl.DateTimeFormat("en", { month: "short" }).format(date)}</span></div><div className="min-w-0"><h3 className="font-display text-[18px] font-bold leading-snug">{event.title}</h3><p className="mt-2 text-[13px] leading-5 text-slate-500">{event.startTime}{event.endTime ? `–${event.endTime}` : ""} · {event.venue}</p><p className="mt-2 text-[14px] leading-6 text-slate-500">{event.description}</p></div></article>;
}
