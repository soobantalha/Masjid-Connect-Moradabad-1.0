import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, Bell, CalendarDays, ChevronRight, Clock3, MapPin, Navigation, ShieldCheck, Sparkles } from "lucide-react";
import { getAnnouncements, getCityAnnouncements, getMosqueEvents, getMosques, getSchedule } from "@/lib/server-data";
import { EnvironmentNotice, PrivacyNote, SectionHeading } from "@/components/notices";
import { NextPrayerCard, PrayerTimesPanel, QuickActions } from "@/components/prayer";
import { MosqueCard } from "@/components/mosque-card";
import { InstallPrompt } from "@/components/install-prompt";
import { AdSlot } from "@/components/ad-slot";
import { BrandMark } from "@/components/logo";
import { VisitorGreeting } from "@/components/visitor-greeting";

export const revalidate = 60;

export default async function HomePage() {
  const mosques = await getMosques();
  const featured = mosques[0];
  if (!featured) {
    const cityAnnouncements = await getCityAnnouncements();
    return <><EnvironmentNotice /><div className="page-shell py-24 text-center"><p className="eyebrow">Network setup</p><h1 className="mt-3 font-display text-4xl font-bold">No verified mosques are published yet.</h1><p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-slate-500">Approved mosque records will appear here after Super Admin verification. Mosque Manager applicants can submit a request for independent review.</p><Link href="/manager/register" className="primary-button mt-7">Request Mosque Manager verification</Link></div>
      {cityAnnouncements.length > 0 && <section className="page-shell pb-20"><SectionHeading eyebrow="City announcements" title="Updates for Moradabad" /><div className="grid gap-4 md:grid-cols-2">{cityAnnouncements.slice(0, 4).map((announcement) => <article key={announcement.id} className="solid-card rounded-[24px] p-6"><p className="eyebrow">{announcement.priority} · {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(announcement.publishedAt))}</p><h2 className="mt-3 font-display text-xl font-bold">{announcement.title}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-500">{announcement.body}</p></article>)}</div></section>}
    </>;
  }
  const [schedule, announcements, cityAnnouncements, mosqueEvents] = await Promise.all([
    getSchedule(featured.id),
    getAnnouncements(featured.id),
    getCityAnnouncements(),
    getMosqueEvents(featured.id),
  ]);
  const latestAnnouncement = [...announcements, ...cityAnnouncements]
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))[0];
  return (
    <>
      <EnvironmentNotice />
      <section className="relative overflow-hidden">
        <div className="geo-pattern pointer-events-none absolute inset-0 opacity-60" />
        <div className="page-shell relative grid items-center gap-10 pb-14 pt-10 sm:pt-16 lg:grid-cols-[1.05fr_.95fr] lg:pb-20 lg:pt-20">
          <div className="animate-fade-up">
            <div className="pill border-champagne/40 bg-champagne/10 text-champagne-dark dark:text-champagne"><Sparkles size={12} /><VisitorGreeting /></div>
            <h1 className="mt-6 max-w-2xl font-display text-[42px] font-bold leading-[1.04] tracking-[-.055em] text-emerald-950 dark:text-white sm:text-6xl lg:text-[68px]">Your mosque,<br /><span className="text-champagne-dark dark:text-champagne">closer than ever.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg">Find verified mosque information, daily Azaan and Jamaat timings, local announcements and community events — all in one calm, simple place.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link href="/mosques" className="primary-button !px-6 !py-3.5">Find a mosque<ArrowRight size={17} /></Link><Link href="/events" className="secondary-button !px-6 !py-3.5">Explore community events</Link></div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-[11px] font-medium text-slate-500"><span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-emerald-700 dark:text-champagne" />Manually verified Mosque Managers</span><span className="flex items-center gap-1.5"><Clock3 size={14} className="text-emerald-700 dark:text-champagne" />Separate Azaan & Jamaat</span><span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-emerald-700 dark:text-champagne" />No visitor account</span></div>
          </div>
          <div className="animate-fade-up [animation-delay:120ms]"><div className="glass-card relative rounded-[34px] p-3 sm:p-4"><div className="absolute -inset-5 -z-10 rounded-[44px] bg-gradient-to-br from-champagne/20 via-transparent to-emerald-700/10 blur-2xl" /><div className="rounded-[27px] bg-white/55 p-3 dark:bg-white/[.025] sm:p-4"><div className="mb-4 flex items-center justify-between px-2 pt-1"><div className="flex items-center gap-2"><BrandMark size={30} /><div><p className="text-xs font-bold">{featured.name}, {featured.locality}</p><p className="text-[9px] text-slate-400">{"Verified mosque · published schedule"}</p></div></div><span className="pill border-emerald-600/15 bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"><BadgeCheck size={11} />Verified</span></div><NextPrayerCard timings={schedule.timings} /><div className="mt-3 grid grid-cols-3 gap-2">{(["fajr", "maghrib", "isha"] as const).map((name) => <div key={name} className="rounded-2xl border bg-white/65 p-3 text-center dark:bg-white/5"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{name}</p><p className="mt-1 text-sm font-bold tabular-nums">{schedule.timings[name].jamaat ? new Date(`2000-01-01T${schedule.timings[name].jamaat}:00`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "—"}</p><p className="mt-0.5 text-[9px] text-slate-400">Jamaat</p></div>)}</div></div></div></div>
        </div>
      </section>

      <div className="page-shell"><QuickActions /></div>

      <section className="page-shell mt-16 sm:mt-20">
        <SectionHeading eyebrow="Your daily companion" title="One place for every prayer" description="A clear distinction between calculated Azaan estimates and congregation times published by a verified mosque." action={<Link href={`/mosques/${featured.id}`} className="secondary-button hidden !min-h-10 !px-4 !text-xs sm:inline-flex">Full timetable<ChevronRight size={14} /></Link>} />
        <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]"><PrayerTimesPanel timings={schedule.timings} source={schedule.source} mosqueName={featured.name} /><div className="space-y-5"><div className="solid-card rounded-[28px] p-6"><div className="flex items-start gap-4"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-champagne/20 text-champagne-dark"><Bell size={19} /></div><div><p className="eyebrow">{latestAnnouncement ? (latestAnnouncement.mosqueId ? `Latest mosque announcement · ${featured.name}` : "City announcement · Moradabad") : "Latest announcement"}</p><h3 className="mt-2 font-display text-lg font-bold">{latestAnnouncement?.title ?? "No new announcements"}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-500">{latestAnnouncement?.body ?? "This mosque has not published an announcement yet."}</p></div></div></div><PrivacyNote /><div className="glass-card rounded-[28px] p-6"><p className="eyebrow">Community this week</p>{mosqueEvents.slice(0, 2).map((event) => <div key={event.id} className="mt-4"><div className="flex gap-4"><div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950"><span className="text-lg font-bold leading-none">{new Date(`${event.date}T12:00:00`).getDate()}</span><span className="mt-1 text-[9px] uppercase tracking-wider">{new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(`${event.date}T12:00:00`))}</span></div><div><h3 className="font-bold leading-snug">{event.title}</h3><p className="mt-1 text-xs text-slate-500">{event.startTime} · {event.venue}</p></div></div></div>)}<Link href="/events" className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-champagne">Explore events<ArrowRight size={13} /></Link></div></div></div>
      </section>

      {(cityAnnouncements.length > 0 || announcements.length > 0) && <section className="page-shell mt-16 sm:mt-20">
        <SectionHeading eyebrow="Verified updates" title="Announcements" description="Mosque notices and city-wide updates are published separately and shown with their real publication status." />
        <div className="grid gap-6 lg:grid-cols-2">
          {cityAnnouncements.length > 0 && <div><div className="mb-4 flex items-center gap-2"><Bell size={16} className="text-champagne-dark" /><h3 className="font-display text-lg font-bold">City-wide · Moradabad</h3></div><div className="space-y-4">{cityAnnouncements.slice(0, 4).map((announcement) => <article key={announcement.id} className="solid-card rounded-[24px] p-6"><div className="flex items-center justify-between gap-3"><span className="pill border-champagne/40 bg-champagne/10 text-champagne-dark">{announcement.priority}</span><time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(announcement.publishedAt))}</time></div><h4 className="mt-4 font-display text-lg font-bold">{announcement.title}</h4><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-500">{announcement.body}</p></article>)}</div></div>}
          {announcements.length > 0 && <div><div className="mb-4 flex items-center gap-2"><MapPin size={16} className="text-emerald-700 dark:text-champagne" /><h3 className="font-display text-lg font-bold">{featured.name}</h3></div><div className="space-y-4">{announcements.slice(0, 4).map((announcement) => <article key={announcement.id} className="solid-card rounded-[24px] border-l-4 border-l-champagne p-6"><div className="flex items-center justify-between gap-3"><span className="pill">{announcement.priority}</span><time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(announcement.publishedAt))}</time></div><h4 className="mt-4 font-display text-lg font-bold">{announcement.title}</h4><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-500">{announcement.body}</p></article>)}</div></div>}
        </div>
      </section>}

      <section className="page-shell mt-16 sm:mt-20"><SectionHeading eyebrow="Across Moradabad" title="Discover mosques near you" description="Browse by locality, view the map and save the mosque you visit most." action={<Link href="/explore" className="secondary-button hidden !min-h-10 !px-4 !text-xs sm:inline-flex">Explore all<ArrowRight size={14} /></Link>} /><div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{mosques.slice(0, 3).map((mosque) => <MosqueCard key={mosque.id} mosque={mosque} />)}</div></section>

      <section className="page-shell mt-16"><div className="relative overflow-hidden rounded-[32px] bg-emerald-950 p-7 text-white sm:p-10 lg:p-12"><div className="geo-pattern absolute inset-0" /><div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]"><div><p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">For mosque committees</p><h2 className="mt-3 max-w-2xl font-display text-3xl font-bold tracking-[-.04em] sm:text-4xl">Keep your community informed with verified access.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-white/60">Mosque Manager accounts are not open public registrations. Every request is checked with the mosque committee before access is granted. No documents are collected in V1.0.</p></div><Link href="/manager/register" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-champagne px-6 py-3 text-sm font-bold text-emerald-950 transition hover:-translate-y-0.5 hover:bg-champagne-light">Request verification<ArrowRight size={16} /></Link></div></div></section>
      <section className="page-shell mt-12"><AdSlot slot="home-bottom" /></section>
      <InstallPrompt />
    </>
  );
}
