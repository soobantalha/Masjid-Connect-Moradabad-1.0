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

export default async function MainAppPage() {
  const mosques = await getMosques();
  const featured = mosques[0];
  if (!featured) {
    return <div className="page-shell py-16"><div className="solid-card rounded-[28px] p-8 text-center"><BrandMark size={58} /><h1 className="mt-6 font-display text-3xl font-bold">No verified mosques published</h1><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">The public directory is empty. A verified administrator can publish a mosque from the secure workspace.</p></div></div>;
  }
  const [schedule, announcements, cityAnnouncements, mosqueEvents] = await Promise.all([
    getSchedule(featured.id),
    getAnnouncements(featured.id),
    getCityAnnouncements(),
    getMosqueEvents(featured.id),
  ]);
  const latestAnnouncement = [...announcements, ...cityAnnouncements]
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))[0];
  const today = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  return (
    <>
      <EnvironmentNotice />

      <section className="relative overflow-hidden">
        <div className="landing-aurora pointer-events-none absolute inset-0" />
        <div className="page-shell relative pb-7 pt-6 sm:pb-10 sm:pt-10 lg:pt-14">
          <div className="flex items-start justify-between gap-5">
            <div className="animate-fade-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-champagne/35 bg-white/65 px-3 py-1.5 text-[12px] font-semibold text-champagne-dark shadow-sm backdrop-blur-xl dark:bg-white/[.05] dark:text-champagne">
                <Sparkles size={13} />
                <VisitorGreeting />
              </div>
              <h1 className="mt-5 max-w-[820px] font-display text-[42px] font-bold leading-[1.02] tracking-[-.055em] text-emerald-950 dark:text-white sm:text-6xl lg:text-[68px]">
                Your salah, <span className="text-champagne-dark dark:text-champagne">beautifully clear.</span>
              </h1>
              <p className="mt-4 max-w-xl text-[16px] leading-7 text-slate-600 dark:text-slate-300 sm:text-[17px]">
                Verified mosque times, local announcements and community events — thoughtfully brought together for Moradabad.
              </p>
            </div>
            <div className="hidden shrink-0 rounded-[22px] border bg-white/60 px-5 py-4 text-right shadow-sm backdrop-blur-xl dark:bg-white/[.04] sm:block">
              <p className="text-[11px] font-bold uppercase tracking-[.15em] text-slate-400">Today</p>
              <p className="mt-1 text-[15px] font-semibold text-emerald-950 dark:text-white">{today}</p>
              <p className="mt-1 flex items-center justify-end gap-1.5 text-[13px] text-slate-500"><MapPin size={13} />Moradabad, UP</p>
            </div>
          </div>

          <div className="mt-7 grid gap-4 lg:grid-cols-[minmax(0,1.18fr)_minmax(320px,.82fr)] lg:items-stretch">
            <NextPrayerCard timings={schedule.timings} />
            <div className="grid grid-cols-2 gap-3">
              <QuickLink href="/mosques" icon={MapPin} eyebrow="Directory" title="Find a mosque" text="Verified profiles & directions" />
              <QuickLink href="/events" icon={CalendarDays} eyebrow="Community" title="Events" text="Programmes near you" />
              <QuickLink href={`/mosques/${featured.id}`} icon={Clock3} eyebrow="Today" title="Today’s Jamaat" text={featured.name} />
              <QuickLink href="/settings" icon={ShieldCheck} eyebrow="Private" title="Preferences" text="Language, theme & data" />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><BadgeCheck size={15} className="text-emerald-700 dark:text-champagne" />Manually verified managers</span>
            <span className="flex items-center gap-1.5"><Clock3 size={15} className="text-emerald-700 dark:text-champagne" />Azaan & Jamaat kept separate</span>
            <span className="flex items-center gap-1.5"><ShieldCheck size={15} className="text-emerald-700 dark:text-champagne" />No visitor account</span>
          </div>
        </div>
      </section>

      <div className="page-shell">
        <QuickActions />
      </div>

      <section className="page-shell mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Your daily companion"
          title="Today’s prayer times"
          description={`Azaan estimates and congregation times for ${featured.name}. Always check the mosque’s latest published times before travelling.`}
          action={<Link href={`/mosques/${featured.id}`} className="secondary-button hidden !min-h-11 !px-4 !text-sm sm:inline-flex">View today’s times<ChevronRight size={16} /></Link>}
        />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.16fr)_minmax(310px,.84fr)]">
          <PrayerTimesPanel timings={schedule.timings} source={schedule.source} mosqueName={featured.name} maghribAutomatic={schedule.maghribAutomatic} />
          <div className="space-y-5">
            <article className="solid-card rounded-[26px] p-5 sm:p-6">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-champagne/15 text-champagne-dark dark:text-champagne"><Bell size={20} /></span>
                <div className="min-w-0">
                  <p className="eyebrow">{latestAnnouncement ? (latestAnnouncement.mosqueId ? `Latest · ${featured.name}` : "City announcement") : "Latest announcement"}</p>
                  <h3 className="mt-2 font-display text-[19px] font-bold leading-snug tracking-[-.025em]">{latestAnnouncement?.title ?? "No new announcements"}</h3>
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[15px] leading-6 text-slate-500 dark:text-slate-400">{latestAnnouncement?.body ?? "This mosque has not published an announcement yet."}</p>
                </div>
              </div>
              <Link href={`/mosques/${featured.id}`} className="mt-5 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">View mosque profile<ArrowRight size={15} /></Link>
            </article>

            <article className="solid-card rounded-[26px] p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div><p className="eyebrow">This week</p><h3 className="mt-1.5 font-display text-[20px] font-bold tracking-[-.03em]">Community events</h3></div>
                <Link href="/events" className="icon-button !h-10 !w-10" aria-label="View all events"><ArrowRight size={17} /></Link>
              </div>
              <div className="mt-4 divide-y">
                {mosqueEvents.slice(0, 2).map((event) => (
                  <div key={event.id} className="flex gap-4 py-4 first:pt-2">
                    <div className="flex h-[58px] w-[58px] shrink-0 flex-col items-center justify-center rounded-[18px] bg-emerald-950 text-white dark:bg-champagne dark:text-emerald-950">
                      <span className="text-[20px] font-bold leading-none">{new Date(`${event.date}T12:00:00`).getDate()}</span>
                      <span className="mt-1 text-[10px] font-bold uppercase tracking-wider">{new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(`${event.date}T12:00:00`))}</span>
                    </div>
                    <div className="min-w-0"><h4 className="font-semibold leading-snug">{event.title}</h4><p className="mt-1 text-[13px] leading-5 text-slate-500">{event.startTime} · {event.venue}</p></div>
                  </div>
                ))}
                {mosqueEvents.length === 0 && <p className="py-5 text-[14px] leading-6 text-slate-500">No programmes published yet. City-wide events are listed on the events page.</p>}
              </div>
            </article>
            <PrivacyNote />
          </div>
        </div>
      </section>

      {(cityAnnouncements.length > 0 || announcements.length > 0) && <section className="page-shell mt-14 sm:mt-20">
        <SectionHeading eyebrow="Verified updates" title="Announcements" description="Mosque notices and city-wide updates, with their real publication status." />
        <div className="grid gap-5 lg:grid-cols-2">
          {cityAnnouncements.length > 0 && <AnnouncementGroup title="City-wide · Moradabad" icon={Bell} announcements={cityAnnouncements.slice(0, 3)} />}
          {announcements.length > 0 && <AnnouncementGroup title={featured.name} icon={MapPin} announcements={announcements.slice(0, 3)} accent />}
        </div>
      </section>}

      <section className="page-shell mt-14 sm:mt-20">
        <SectionHeading eyebrow="Across Moradabad" title="Discover mosques" description="Browse verified profiles, facilities, daily prayer times and directions." action={<Link href="/explore" className="secondary-button hidden !min-h-11 !px-4 !text-sm sm:inline-flex">Explore all<ArrowRight size={16} /></Link>} />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {mosques.slice(0, 3).map((mosque) => <MosqueCard key={mosque.id} mosque={mosque} />)}
        </div>
        <Link href="/explore" className="secondary-button mt-5 w-full sm:hidden">Explore all mosques<ArrowRight size={17} /></Link>
      </section>

      <section className="page-shell mt-14 sm:mt-20">
        <div className="relative overflow-hidden rounded-[30px] bg-emerald-950 p-6 text-white sm:p-10 lg:p-12">
          <div className="geo-pattern absolute inset-0" />
          <div className="relative grid items-center gap-7 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">For mosque committees</p>
              <h2 className="mt-3 max-w-2xl font-display text-[28px] font-bold leading-[1.12] tracking-[-.04em] sm:text-4xl">Keep your community informed with verified access.</h2>
              <p className="mt-4 max-w-2xl text-[15px] leading-7 text-white/65">Every Mosque Manager request is checked before access is granted. Your assigned mosque, and only that mosque, remains under your care.</p>
            </div>
            <Link href="/manager/register" className="inline-flex min-h-[54px] shrink-0 items-center justify-center gap-2 rounded-[17px] bg-champagne px-6 py-3 text-[15px] font-bold text-emerald-950 transition hover:-translate-y-0.5 hover:bg-champagne-light">Request verification<ArrowRight size={17} /></Link>
          </div>
        </div>
      </section>
      <section className="page-shell mt-10"><AdSlot slot="home-bottom" /></section>
      <InstallPrompt />
    </>
  );
}

function QuickLink({ href, icon: Icon, eyebrow, title, text }: { href: string; icon: typeof MapPin; eyebrow: string; title: string; text: string }) {
  return <Link href={href} className="group solid-card flex min-h-[132px] flex-col rounded-[24px] p-4 sm:p-5">
    <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-emerald-950/[.055] text-emerald-800 transition group-hover:bg-emerald-950 group-hover:text-champagne dark:bg-white/[.06] dark:text-champagne dark:group-hover:bg-champagne dark:group-hover:text-emerald-950"><Icon size={19} /></span>
    <span className="mt-auto pt-4"><span className="block text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">{eyebrow}</span><span className="mt-1 block font-display text-[17px] font-bold leading-tight tracking-[-.025em]">{title}</span><span className="mt-1 line-clamp-1 block text-[12px] text-slate-500">{text}</span></span>
  </Link>;
}

function AnnouncementGroup({ title, icon: Icon, announcements, accent = false }: { title: string; icon: typeof Bell; announcements: { id: string; priority: string; title: string; body: string; publishedAt: string }[]; accent?: boolean }) {
  return <div>
    <div className="mb-4 flex items-center gap-2"><Icon size={17} className="text-champagne-dark" /><h3 className="font-display text-[18px] font-bold">{title}</h3></div>
    <div className="space-y-3.5">
      {announcements.map((announcement) => <article key={announcement.id} className={`solid-card rounded-[24px] p-5 ${accent ? "border-s-4 border-s-champagne" : ""}`}>
        <div className="flex items-center justify-between gap-3"><span className="pill">{announcement.priority}</span><time className="text-[12px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(announcement.publishedAt))}</time></div>
        <h4 className="mt-3 font-display text-[18px] font-bold leading-snug">{announcement.title}</h4>
        <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[14px] leading-6 text-slate-500">{announcement.body}</p>
      </article>)}
    </div>
  </div>;
}
