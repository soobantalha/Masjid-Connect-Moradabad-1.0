import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck, CalendarDays, Clock3, MapPin, Navigation, Phone } from "lucide-react";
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
    openGraph: {
      type: "website",
      title: mosque.name,
      description,
      url: `/mosques/${mosque.id}`,
    },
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
    ...(mosque.latitude != null && mosque.longitude != null
      ? { geo: { "@type": "GeoCoordinates", latitude: mosque.latitude, longitude: mosque.longitude } }
      : {}),
    ...(mosque.phone ? { telephone: mosque.phone } : {}),
  };

  return <div className="page-shell pt-7 sm:pt-10">
    <JsonLd data={mosqueJsonLd} />
    <TimetableCache mosqueId={id} timings={schedule.timings} source={schedule.source} date={schedule.date} />
    <div className="flex items-center justify-between gap-4"><BackToDirectory /><div className="flex gap-2"><FavouriteButton mosqueId={id} /><ShareButton name={mosque.name} id={id} /></div></div>
    <ManagerIdentityNote mosqueId={id} />
    <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]"><div><div className="flex flex-wrap items-center gap-2"><span className="pill border-emerald-700/15 bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"><BadgeCheck size={12} />Verified mosque</span><span className="pill">Mosque ID · {mosque.id.toUpperCase()}</span></div><h1 className="mt-4 font-display text-4xl font-bold tracking-[-.05em] sm:text-5xl">{mosque.name}</h1><p className="mt-4 flex max-w-2xl items-start gap-2 text-sm leading-6 text-slate-500"><MapPin size={17} className="mt-0.5 shrink-0 text-champagne-dark" />{mosque.address}, {mosque.locality}, {mosque.city}, {mosque.state} {mosque.postalCode}</p><div className="mt-6 flex flex-wrap gap-3"><a href={mapsUrl(mosque)} target="_blank" rel="noreferrer" className="primary-button"><Navigation size={16} />Get directions</a><Link href="#monthly" className="secondary-button">Monthly timetable</Link></div><div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><Clock3 size={13} />{updated}</span>{mosque.facilities?.map((facility) => <span key={facility} className="pill">{facility}</span>)}</div></div><aside className="solid-card h-fit rounded-[28px] p-6"><span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"><BadgeCheck size={13} />Verified listing</span><h2 className="mt-4 font-display text-xl font-bold">Trusted mosque information</h2><ul className="mt-4 space-y-3 text-xs leading-5 text-slate-500"><li className="flex gap-2"><BadgeCheck size={14} className="mt-0.5 shrink-0 text-emerald-700" />Mosque identity and Mosque Manager role are reviewed before access.</li><li className="flex gap-2"><BadgeCheck size={14} className="mt-0.5 shrink-0 text-emerald-700" />Azaan and Jamaat times are published separately from calculated estimates.</li><li className="flex gap-2"><BadgeCheck size={14} className="mt-0.5 shrink-0 text-emerald-700" />Private contact records are never shown publicly.</li></ul><Link href="/about" className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-champagne">How verification works<ArrowRight size={13} /></Link></aside></section>
    {(mosque.imamName || mosque.mutawalliName || mosque.maktabAvailable || mosque.janazahAvailable || mosque.charpaiAvailable) && <section className="mt-8"><SectionHeading eyebrow="Community services" title="Facilities & leadership" description="Details supplied by the verified Mosque Manager or reviewing administrator." /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{mosque.imamName && <ServiceCard label="Imam" value={mosque.imamName} />}{mosque.mutawalliName && <ServiceCard label="Mutawalli" value={mosque.mutawalliName} />}{mosque.maktabAvailable && <ServiceCard label="Maktab" value={mosque.maktabDetails || "Available"} />}{mosque.janazahAvailable && <ServiceCard label="Janazah" value="Facility available" />}{mosque.charpaiAvailable && <ServiceCard label="Charpai" value={mosque.charpaiCount ? `${mosque.charpaiCount} available` : "Available"} />}</div></section>}
    <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]"><div className="space-y-6"><NextPrayerCard timings={schedule.timings} /><PrayerTimesPanel timings={schedule.timings} source={schedule.source} mosqueName={mosque.name} /></div><aside className="space-y-5"><div className="solid-card rounded-[26px] p-5"><p className="eyebrow">At a glance</p><dl className="mt-4 space-y-4 text-sm"><div className="flex justify-between gap-4 border-b pb-3"><dt className="text-slate-500">Locality</dt><dd className="font-semibold">{mosque.locality}</dd></div><div className="flex justify-between gap-4 border-b pb-3"><dt className="text-slate-500">Today’s Maghrib</dt><dd className="font-bold tabular-nums">{displayClock(schedule.timings.maghrib.jamaat)}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Record status</dt><dd className="font-semibold text-emerald-700 dark:text-champagne">Active</dd></div></dl></div><PrivacyNote /></aside></section>
    {announcements.length > 0 && <section className="mt-12"><SectionHeading eyebrow="From the mosque" title="Announcements" /><div className="grid gap-4 md:grid-cols-2">{announcements.map((announcement) => <article key={announcement.id} className="solid-card rounded-[24px] border-l-4 border-l-champagne p-6"><div className="flex items-center justify-between gap-3"><span className="pill border-champagne/40 bg-champagne/10 text-champagne-dark">{announcement.priority}</span><time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(announcement.publishedAt))}</time></div><h3 className="mt-4 font-display text-lg font-bold">{announcement.title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{announcement.body}</p></article>)}</div></section>}
    <section className="mt-12" id="monthly"><MonthlyTimetable verifiedToday={schedule.timings} /></section>
    {events.length > 0 && <section className="mt-12"><SectionHeading eyebrow="At this mosque" title="Upcoming events" action={<Link href="/events" className="text-xs font-bold text-emerald-800 dark:text-champagne">All city events →</Link>} /><div className="grid gap-4 md:grid-cols-2">{events.map((event) => <EventCard key={event.id} event={event} />)}</div></section>}
    <section className="mt-12"><AdSlot slot="mosque-profile-bottom" /></section>
  </div>;
}

function ServiceCard({ label, value }: { label: string; value: string }) {
  return <div className="solid-card rounded-[24px] p-5"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">{label}</p><p className="mt-2 text-sm font-semibold leading-6">{value}</p></div>;
}

function EventCard({ event }: { event: MosqueEvent }) {
  const date = new Date(`${event.date}T12:00:00`);
  return <article className="solid-card flex gap-5 rounded-[24px] p-5"><div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950"><span className="text-xl font-bold">{date.getDate()}</span><span className="text-[9px] uppercase tracking-wider">{new Intl.DateTimeFormat("en", { month: "short" }).format(date)}</span></div><div><h3 className="font-display font-bold">{event.title}</h3><p className="mt-2 text-xs leading-5 text-slate-500">{event.startTime}{event.endTime ? `–${event.endTime}` : ""} · {event.venue}</p><p className="mt-2 text-sm leading-6 text-slate-500">{event.description}</p></div></article>;
}
