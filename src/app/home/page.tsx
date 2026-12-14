import Link from "next/link";
import { ArrowRight, BadgeCheck, Bell, CalendarDays, Clock3, Info, MapPin, PhoneCall, ShieldCheck, Sparkles } from "lucide-react";
import { getAnnouncements, getGlobalEvents, getMosques, getSchedule } from "@/lib/server-data";
import { EnvironmentNotice, SectionHeading } from "@/components/notices";
import { NextPrayerCard, QuickActions } from "@/components/prayer";
import { PersonalizedPrayerSchedule } from "@/components/personalized-prayer";
import { MosqueCard } from "@/components/mosque-card";
import { InstallPrompt } from "@/components/install-prompt";
import { AdSlot } from "@/components/ad-slot";
import { BrandMark } from "@/components/logo";
import { VisitorGreeting } from "@/components/visitor-greeting";
import { calculateMoradabadPrayers, dateFromKey, dateKeyInMoradabad, displayClock } from "@/lib/prayer";

export const revalidate = 60;

export default async function MainAppPage() {
  const mosques = await getMosques();
  const featured = mosques[0];
  if (!featured) {
    return <div className="page-shell py-16"><div className="solid-card rounded-[28px] p-8 text-center"><BrandMark size={58} /><h1 className="mt-6 font-display text-3xl font-bold">No verified mosques published</h1><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">The public directory is empty. A verified administrator can publish a mosque from the secure workspace.</p></div></div>;
  }
  const [scheduleChoices, publicAnnouncements, cityEvents] = await Promise.all([
    Promise.all(mosques.map(async (mosque) => ({
      mosque,
      schedule: await getSchedule(mosque.id),
    }))),
    getAnnouncements(),
    getGlobalEvents(),
  ]);
  const cityAnnouncements = publicAnnouncements.filter((announcement) => !announcement.mosqueId);
  const announcements = publicAnnouncements.filter((announcement) => announcement.mosqueId);
  const latestAnnouncement = publicAnnouncements[0];
  const latestCityEvent = cityEvents[0];
  const cityTimings = calculateMoradabadPrayers(dateFromKey(dateKeyInMoradabad()));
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
            <NextPrayerCard timings={cityTimings} variant="city" locationLabel="Moradabad" />
            <div className="grid grid-cols-2 gap-3 auto-rows-fr">
              <QuickLink href="/mosques" icon={MapPin} eyebrow="Directory" title="Find a mosque" text="Verified profiles & directions" />
              <QuickLink href="#daily-schedule" icon={Clock3} eyebrow="Personalised" title="Daily Schedule" text="Favourite / best available" />
              {latestCityEvent && <QuickLink
                href="/events#city-events"
                icon={CalendarDays}
                eyebrow="Latest city event"
                title={latestCityEvent.title}
                text={`${formatEventDate(latestCityEvent.date)} · ${displayClock(latestCityEvent.startTime)} · ${latestCityEvent.venue}`}
              />}
              {latestAnnouncement && <QuickLink
                href={latestAnnouncement.mosqueId ? `/mosques/${latestAnnouncement.mosqueId}` : "#announcements"}
                icon={Bell}
                eyebrow="Latest update"
                title={latestAnnouncement.title}
                text={latestAnnouncement.body.replace(/\s+/g, " ").slice(0, 76)}
              />}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><BadgeCheck size={15} className="text-emerald-700 dark:text-champagne" />Manually verified managers</span>
            <span className="flex items-center gap-1.5"><Clock3 size={15} className="text-emerald-700 dark:text-champagne" />Azaan & Jamaat kept separate</span>
            <span className="flex items-center gap-1.5"><ShieldCheck size={15} className="text-emerald-700 dark:text-champagne" />No visitor account</span>
            <button type="button" onClick={() => window.dispatchEvent(new Event("mcm:open-demo"))} className="flex min-h-11 items-center gap-1.5 font-bold text-emerald-800 underline decoration-champagne decoration-2 underline-offset-4 dark:text-champagne">Take the 2-minute demo<ArrowRight size={14} /></button>
          </div>
        </div>
      </section>

      <div className="page-shell">
        <QuickActions />
      </div>

      <PersonalizedPrayerSchedule choices={scheduleChoices} />

      <section className="page-shell mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Useful right now"
          title="Latest updates & practical guidance"
          description="Verified community content when it is available, plus practical guidance for your next visit."
        />
        <div className={`grid gap-5 md:grid-cols-2 ${latestAnnouncement ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
          {latestAnnouncement && <article className="solid-card relative overflow-hidden rounded-[28px] p-6 sm:p-7">
            <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-champagne/10 blur-3xl" />
            <div className="relative flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-champagne/15 text-champagne-dark dark:text-champagne"><Bell size={20} /></span>
              <div className="min-w-0">
                <p className="eyebrow">{latestAnnouncement.mosqueId ? "Latest mosque update" : "City announcement"}</p>
                <h3 className="mt-2 font-display text-[22px] font-bold leading-snug tracking-[-.03em]">{latestAnnouncement.title}</h3>
                <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[15px] leading-7 text-slate-500 dark:text-slate-400">{latestAnnouncement.body}</p>
              </div>
            </div>
            <Link href={latestAnnouncement.mosqueId ? `/mosques/${latestAnnouncement.mosqueId}` : "#announcements"} className="relative mt-6 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">View update<ArrowRight size={15} /></Link>
          </article>}

          <article className="relative overflow-hidden rounded-[28px] bg-emerald-950 p-6 text-white shadow-[0_18px_48px_rgba(6,42,32,.14)] sm:p-7">
            <div className="geo-pattern absolute inset-0 opacity-45" />
            <div className="relative flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-champagne text-emerald-950"><Info size={20} /></span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[.17em] text-champagne">Before you leave</p>
                <h3 className="mt-2 font-display text-[22px] font-bold leading-snug tracking-[-.03em]">Confirm today’s Jamaat before you travel.</h3>
                <p className="mt-2 text-[15px] leading-7 text-white/65">Jamaat is published by the mosque, not calculated by the city widget. Open your favourite or the best available schedule and confirm a last-minute change with the mosque.</p>
              </div>
            </div>
            <Link href="#daily-schedule" className="relative mt-6 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-champagne">Check Daily Schedule<ArrowRight size={15} /></Link>
          </article>

          <article className="solid-card relative overflow-hidden rounded-[28px] border-champagne/30 p-6 sm:p-7">
            <div className="absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-champagne/10 blur-3xl" />
            <div className="relative flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Clock3 size={20} /></span>
              <div>
                <p className="eyebrow">Good to know</p>
                <h3 className="mt-2 font-display text-[22px] font-bold leading-snug tracking-[-.03em]">Azaan and Jamaat are different.</h3>
                <p className="mt-2 text-[15px] leading-7 text-slate-500 dark:text-slate-300">Azaan is the call to prayer. Jamaat is when the congregation begins at the mosque. Compare both in the daily schedule before you set off.</p>
              </div>
            </div>
            <Link href="#daily-schedule" className="relative mt-6 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">Compare today’s times<ArrowRight size={15} /></Link>
          </article>

          <article className="relative overflow-hidden rounded-[28px] border border-champagne/35 bg-gradient-to-br from-champagne/[.2] via-white to-emerald-950/[.05] p-6 sm:p-7 dark:from-champagne/[.1] dark:via-[#0c211a] dark:to-emerald-950/30">
            <div className="relative flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-champagne text-emerald-950"><PhoneCall size={20} /></span>
              <div>
                <p className="eyebrow">Before a visit</p>
                <h3 className="mt-2 font-display text-[22px] font-bold leading-snug tracking-[-.03em]">Use the mosque’s official public contact.</h3>
                <p className="mt-2 text-[15px] leading-7 text-slate-600 dark:text-slate-300">Visitors and people outside Moradabad can call the contact marked official on a mosque profile. Private manager and verification numbers are never shown.</p>
              </div>
            </div>
            <Link href="/mosques" className="relative mt-6 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">Find a mosque contact<ArrowRight size={15} /></Link>
          </article>
        </div>
      </section>


      {(cityAnnouncements.length > 0 || announcements.length > 0) && <section id="announcements" className="page-shell mt-14 scroll-mt-24 sm:mt-20">
        <SectionHeading eyebrow="Verified updates" title="Announcements" description="Mosque notices and city-wide updates, with their real publication status." />
        <div className="grid gap-5 lg:grid-cols-2">
          {cityAnnouncements.length > 0 && <AnnouncementGroup title="City-wide · Moradabad" icon={Bell} announcements={cityAnnouncements.slice(0, 3)} />}
          {announcements.length > 0 && <AnnouncementGroup title="Latest from mosques" icon={MapPin} announcements={announcements.slice(0, 3)} accent />}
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

function formatEventDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

function QuickLink({ href, icon: Icon, eyebrow, title, text }: { href: string; icon: typeof MapPin; eyebrow: string; title: string; text: string }) {
  return <Link href={href} className="group solid-card relative flex min-h-[142px] flex-col overflow-hidden rounded-[24px] border-emerald-950/10 bg-gradient-to-br from-white to-emerald-950/[.025] p-4 shadow-[0_10px_32px_rgba(6,42,32,.055)] transition duration-300 hover:-translate-y-0.5 hover:border-champagne/60 hover:shadow-[0_18px_44px_rgba(6,42,32,.12)] dark:border-white/10 dark:from-white/[.065] dark:to-white/[.025] sm:p-5">
    <span className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-champagne/70 to-transparent opacity-0 transition group-hover:opacity-100" />
    <span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-emerald-950 text-champagne shadow-sm transition duration-300 group-hover:scale-105 group-hover:bg-champagne group-hover:text-emerald-950 dark:bg-champagne dark:text-emerald-950 dark:group-hover:bg-champagne-light"><Icon size={19} /></span>
    <span className="mt-auto pt-4"><span className="block text-[11px] font-bold uppercase tracking-[.14em] text-champagne-dark dark:text-champagne">{eyebrow}</span><span className="mt-1.5 line-clamp-2 block font-display text-[17px] font-bold leading-tight tracking-[-.025em] text-emerald-950 dark:text-white">{title}</span><span className="mt-1.5 line-clamp-2 block text-[12px] leading-5 text-slate-500 dark:text-slate-300">{text}</span></span>
  </Link>;
}

function AnnouncementGroup({ title, icon: Icon, announcements, accent = false }: { title: string; icon: typeof Bell; announcements: { id: string; priority: string; title: string; body: string; publishedAt: string }[]; accent?: boolean }) {
  return <div>
    <div className="mb-4 flex items-center gap-2"><Icon size={17} className="text-champagne-dark" /><h3 className="font-display text-[18px] font-bold">{title}</h3></div>
    <div className="space-y-3.5">
      {announcements.map((announcement) => <article key={announcement.id} className={`solid-card rounded-[24px] p-5 ${accent ? "border-s-4 border-s-champagne" : ""}`}>
        <div className="flex items-center justify-between gap-3"><span className="pill">{announcement.priority}</span><time className="text-[12px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(announcement.publishedAt))}</time></div>
        <h4 className="mt-3 font-display text-[18px] font-bold leading-snug">{announcement.title}</h4>
        <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[14px] leading-6 text-slate-500">{announcement.body}</p>
      </article>)}
    </div>
  </div>;
}
