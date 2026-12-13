import type { Metadata } from "next";
import Link from "next/link";
import { RamzanCountdown } from "@/components/ramzan-countdown";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  HeartHandshake,
  Info,
  MapPin,
  Moon,
  Sparkles,
  Sunrise,
  Sunset,
  Users,
} from "lucide-react";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Ramzan & Eid — Coming Soon",
  description: "A thoughtful Ramzan companion is being prepared for Moradabad: Sehri and Iftar, Taraweeh updates, Eid guidance and verified Eid namaz information.",
  alternates: { canonical: "/ramzan" },
  openGraph: {
    title: "Ramzan & Eid · Masjid Connect Moradabad",
    description: "Ramzan tools are coming soon. Read the Eid namaz guide and find verified mosques in Moradabad.",
    url: "/ramzan",
  },
};

const upcoming = [
  {
    icon: Sunrise,
    title: "Sehri & Iftar",
    text: "A clear daily Ramzan view for Moradabad, with calculated city times kept separate from mosque-published congregation times.",
  },
  {
    icon: Moon,
    title: "Taraweeh & Qiyam",
    text: "Verified mosque updates, facilities and useful reminders for the last ten nights — published only by authorised mosque teams.",
  },
  {
    icon: Users,
    title: "Eid namaz directory",
    text: "A dedicated place for confirmed Eidgah and mosque prayer times, locations and facilities after local announcements are made.",
  },
  {
    icon: CalendarDays,
    title: "Ramzan planner",
    text: "A respectful, easy-to-save calendar for the blessed month. Dates will remain subject to local moon-sighting confirmation.",
  },
];

const eidSteps = [
  {
    title: "Confirm the local announcement",
    text: "Eid begins after the local moon-sighting announcement. Confirm the date, venue and reporting time with your mosque or the local Eidgah committee.",
  },
  {
    title: "Prepare with intention",
    text: "For Eid-ul-Fitr, ensure Zakat al-Fitr is fulfilled before the prayer. Take a bath, wear clean clothes and leave early with calm and gratitude.",
  },
  {
    title: "Pray two rak’ahs in congregation",
    text: "Eid prayer is two rak’ahs with additional takbirs and no Adhan or Iqamah in the usual way. Follow the imam and the method practised by your local mosque.",
  },
  {
    title: "Listen to the khutbah",
    text: "Remain seated for the sermon after the prayer, greet one another warmly and make dua for family, neighbours and the wider community.",
  },
];

export default function RamzanPage() {
  return <div className="overflow-hidden pb-4">
    <section className="relative">
      <div className="landing-aurora pointer-events-none absolute inset-0" />
      <div className="geo-pattern pointer-events-none absolute inset-0 opacity-50" />
      <div className="page-shell relative pb-12 pt-8 sm:pb-16 sm:pt-12 lg:pb-20 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_.92fr] lg:gap-14">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-champagne/40 bg-white/70 px-3.5 py-2 text-[12px] font-bold uppercase tracking-[.14em] text-champagne-dark shadow-sm backdrop-blur-xl dark:bg-white/[.06] dark:text-champagne">
              <Sparkles size={14} />Ramzan · Coming soon
            </div>
            <p className="mt-7 font-serif text-[30px] leading-none text-champagne-dark dark:text-champagne sm:text-[38px]" lang="ar" dir="rtl">رَمَضَان كَرِيم</p>
            <h1 className="mt-4 max-w-3xl font-display text-[42px] font-bold leading-[1.03] tracking-[-.055em] text-emerald-950 dark:text-white sm:text-6xl lg:text-[68px]">
              A blessed month,<br /><span className="bg-gradient-to-r from-champagne-dark via-champagne to-emerald-700 bg-clip-text text-transparent dark:from-champagne dark:to-emerald-300">beautifully prepared.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[16px] leading-8 text-slate-600 dark:text-slate-300">
              We are carefully preparing Ramzan tools for Moradabad. Until then, find your mosque, check today’s published Azaan and Jamaat times, and read our practical Eid namaz guide.
            </p>
            <div className="mt-7 grid gap-3 min-[430px]:grid-cols-2 sm:flex">
              <Link href="/mosques" className="primary-button !min-h-[54px] !px-6"><MapPin size={17} />Find a mosque</Link>
              <a href="#eid-namaz" className="secondary-button !min-h-[54px] !px-6"><BookOpen size={17} />Eid namaz guide</a>
            </div>
            <div className="mt-7 flex items-start gap-2.5 rounded-[18px] border border-champagne/30 bg-champagne/10 p-4 text-[13px] leading-6 text-slate-600 dark:text-slate-300">
              <Info size={17} className="mt-1 shrink-0 text-champagne-dark dark:text-champagne" />
              <p><strong className="text-emerald-950 dark:text-white">Expected season:</strong> Ramzan 1448 AH is expected around 18 February–20 March 2027. The exact beginning and Eid date depend on local moon sighting and official announcements.</p>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[450px] animate-fade-up [animation-delay:100ms]" aria-hidden="true">
            <div className="absolute -inset-10 -z-10 rounded-full bg-champagne/20 blur-3xl" />
            <div className="relative overflow-hidden rounded-[38px] border border-white/70 bg-white/60 p-3 shadow-[0_30px_90px_rgba(7,44,33,.18)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/[.06]">
              <div className="relative overflow-hidden rounded-[30px] bg-emerald-950 px-6 pb-7 pt-7 text-white">
                <div className="geo-pattern absolute inset-0 opacity-70" />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full border border-champagne/30 bg-champagne/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.14em] text-champagne">Ramzan 1448</span>
                    <Moon size={27} className="text-champagne" />
                  </div>
                  <p className="mt-10 text-center font-serif text-[44px] leading-[1.5] text-champagne sm:text-[52px]" lang="ar" dir="rtl">شَهْرُ رَمَضَانَ</p>
                  <p className="mt-4 text-center text-[13px] leading-6 text-white/60">A month of mercy, reflection and community.</p>
                  <div className="mt-7 grid grid-cols-2 gap-3">
                    <div className="rounded-[20px] border border-white/10 bg-white/[.07] p-4 text-center backdrop-blur-xl">
                      <Sunrise size={20} className="mx-auto text-champagne" />
                      <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">Sehri</p>
                      <p className="mt-1 text-[14px] font-bold">Coming soon</p>
                    </div>
                    <div className="rounded-[20px] border border-white/10 bg-white/[.07] p-4 text-center backdrop-blur-xl">
                      <Sunset size={20} className="mx-auto text-champagne" />
                      <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">Iftar</p>
                      <p className="mt-1 text-[14px] font-bold">Coming soon</p>
                    </div>
                  </div>
                  <div className="mt-3 rounded-[20px] border border-champagne/25 bg-champagne/10 p-4 text-center">
                    <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-champagne">Eid namaz</p>
                    <p className="mt-1 text-[15px] font-bold">Verified local listings in preparation</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="page-shell -mt-2 sm:-mt-4">
      <RamzanCountdown />
    </section>

    <section className="page-shell mt-10 sm:mt-14" aria-labelledby="ramzan-coming-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Being thoughtfully built</p>
          <h2 id="ramzan-coming-title" className="section-title mt-2">Ramzan features, coming soon</h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-slate-500">No placeholder timings and no unverified announcements — each feature will appear only when it is ready and useful.</p>
        </div>
        <span className="pill w-fit"><Sparkles size={13} />In preparation</span>
      </div>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {upcoming.map(({ icon: Icon, title, text }) => <article key={title} className="group solid-card rounded-[26px] p-5 transition duration-300 hover:-translate-y-1 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="flex h-[48px] w-[48px] items-center justify-center rounded-[16px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Icon size={20} /></span>
            <span className="rounded-full bg-champagne/15 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne">Soon</span>
          </div>
          <h3 className="mt-5 font-display text-[20px] font-bold tracking-[-.025em]">{title}</h3>
          <p className="mt-2 text-[14px] leading-7 text-slate-500">{text}</p>
        </article>)}
      </div>
    </section>

    <section className="page-shell mt-14 sm:mt-20" aria-labelledby="expected-dates-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Expected dates · 1448 AH</p>
          <h2 id="expected-dates-title" className="section-title mt-2">A gentle Ramzan timeline</h2>
        </div>
        <p className="max-w-md text-[13px] leading-6 text-slate-500">Planning dates for Moradabad. Local moon sighting and mosque announcements always take precedence.</p>
      </div>
      <ol className="mt-7 grid gap-3 md:grid-cols-4">
        {[
          { date: "Evening · 17 Feb", title: "First Taraweeh", text: "Expected on the eve of the first fast; confirm with your local mosque." },
          { date: "18 Feb 2027", title: "First fast, in shā’ Allāh", text: "Sehri and Iftar planning begins, subject to the moon-sighting announcement." },
          { date: "From about 8 Mar", title: "Last ten nights", text: "A time for Qiyam, Laylat al-Qadr and verified mosque arrangements." },
          { date: "About 20 Mar", title: "Eid-ul-Fitr & Eid namaz", text: "Expected Eid window. Eidgah and mosque prayer listings will follow confirmed announcements." },
        ].map((item, index) => <li key={item.title} className="relative overflow-hidden rounded-[24px] border bg-white/70 p-5 dark:bg-white/[.035]">
          <span className="font-display text-[30px] font-bold leading-none text-emerald-950/10 dark:text-white/10">0{index + 1}</span>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[.13em] text-champagne-dark dark:text-champagne">{item.date}</p>
          <h3 className="mt-2 font-display text-[18px] font-bold leading-snug">{item.title}</h3>
          <p className="mt-2 text-[13px] leading-6 text-slate-500">{item.text}</p>
        </li>)}
      </ol>
    </section>

    <section id="eid-namaz" className="page-shell mt-14 scroll-mt-28 sm:mt-20">
      <div className="relative overflow-hidden rounded-[32px] bg-emerald-950 p-6 text-white sm:p-9 lg:p-12">
        <div className="geo-pattern absolute inset-0" />
        <div className="relative grid gap-9 lg:grid-cols-[.8fr_1.2fr] lg:gap-14">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">Eid-ul-Fitr</p>
            <h2 className="mt-3 font-display text-[32px] font-bold leading-[1.08] tracking-[-.045em] sm:text-[42px]">A simple guide to Eid namaz.</h2>
            <p className="mt-4 text-[15px] leading-7 text-white/60">Eid prayer is a joyful act of worship and community. Use this as a practical reminder, and follow your local imam for details of the congregation.</p>
            <div className="mt-6 rounded-[22px] border border-white/10 bg-white/[.06] p-5 backdrop-blur-xl">
              <p className="font-serif text-[25px] leading-[1.8] text-champagne" lang="ar" dir="rtl">تَقَبَّلَ اللهُ مِنَّا وَمِنْكُمْ</p>
              <p className="mt-2 text-[13px] leading-6 text-white/60">“May Allah accept it from us and from you.” A warm greeting shared on Eid.</p>
            </div>
            <Link href="/events" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-[16px] bg-champagne px-5 py-3 text-[14px] font-bold text-emerald-950 transition hover:-translate-y-0.5 hover:bg-champagne-light">Check community events<ArrowRight size={16} /></Link>
          </div>
          <ol className="space-y-3.5">
            {eidSteps.map((step, index) => <li key={step.title} className="flex gap-4 rounded-[22px] border border-white/10 bg-white/[.055] p-4 backdrop-blur-xl sm:p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-champagne text-[13px] font-bold text-emerald-950">{index + 1}</span>
              <div>
                <h3 className="font-display text-[17px] font-bold">{step.title}</h3>
                <p className="mt-1.5 text-[14px] leading-7 text-white/60">{step.text}</p>
              </div>
            </li>)}
          </ol>
        </div>
      </div>
    </section>

    <section className="page-shell mt-14 sm:mt-20">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="solid-card rounded-[26px] p-6">
          <Clock3 size={22} className="text-champagne-dark dark:text-champagne" />
          <h3 className="mt-4 font-display text-[20px] font-bold">Today remains available</h3>
          <p className="mt-2 text-[14px] leading-7 text-slate-500">Daily Azaan estimates and mosque-verified Jamaat times are already available on the home experience.</p>
          <Link href="/home" className="mt-4 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">View today’s times<ArrowRight size={15} /></Link>
        </div>
        <div className="solid-card rounded-[26px] p-6">
          <MapPin size={22} className="text-champagne-dark dark:text-champagne" />
          <h3 className="mt-4 font-display text-[20px] font-bold">Plan your journey</h3>
          <p className="mt-2 text-[14px] leading-7 text-slate-500">Open a verified mosque profile for its address, facilities and Google Maps directions. Only explicitly public mosque contacts are shown.</p>
          <Link href="/explore" className="mt-4 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">Explore mosques<ArrowRight size={15} /></Link>
        </div>
        <div className="solid-card rounded-[26px] p-6">
          <HeartHandshake size={22} className="text-champagne-dark dark:text-champagne" />
          <h3 className="mt-4 font-display text-[20px] font-bold">Help your mosque prepare</h3>
          <p className="mt-2 text-[14px] leading-7 text-slate-500">Verified Mosque Managers will be able to publish authorised Ramzan and Eid updates when the feature opens.</p>
          <Link href="/manager/register" className="mt-4 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">Request manager access<ArrowRight size={15} /></Link>
        </div>
      </div>
      <p className="mx-auto mt-7 flex max-w-3xl items-start justify-center gap-2 text-center text-[12px] leading-6 text-slate-400"><CheckCircle2 size={15} className="mt-1 shrink-0 text-emerald-700 dark:text-champagne" />Religious dates and congregation arrangements should always be confirmed with local scholars and mosque committees.</p>
    </section>
  </div>;
}
