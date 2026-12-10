import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, Clock3, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/logo";
import { VisitorGreeting } from "@/components/visitor-greeting";

const experiences = [
  {
    icon: Clock3,
    eyebrow: "Every day",
    title: "Prayer, beautifully clear.",
    text: "Calculated city estimates stay separate from congregation times verified and published by each mosque.",
    href: "/home",
    label: "Open prayer times",
  },
  {
    icon: MapPin,
    eyebrow: "Near you",
    title: "Find your mosque.",
    text: "Explore verified mosque profiles, facilities, directions, announcements and local events in one calm directory.",
    href: "/explore",
    label: "Explore the network",
  },
  {
    icon: CalendarDays,
    eyebrow: "Together",
    title: "Never miss what matters.",
    text: "Follow mosque programmes and city-wide community events without creating an account or sharing your phone number.",
    href: "/events",
    label: "Explore events",
  },
];

export default function LandingPage() {
  return <div className="overflow-hidden">
    <section className="relative">
      <div className="landing-aurora pointer-events-none absolute inset-0" />
      <div className="geo-pattern pointer-events-none absolute inset-0 opacity-50" />
      <div className="page-shell relative grid min-h-[calc(100vh-74px)] items-center gap-12 py-16 lg:grid-cols-[1.05fr_.95fr] lg:py-20">
        <div className="animate-fade-up">
          <div className="pill border-champagne/40 bg-white/60 text-champagne-dark shadow-sm backdrop-blur-xl dark:bg-white/5 dark:text-champagne"><Sparkles size={12} /><VisitorGreeting /></div>
          <h1 className="mt-7 max-w-3xl font-display text-[48px] font-bold leading-[.99] tracking-[-.065em] text-emerald-950 dark:text-white sm:text-7xl lg:text-[82px]">Your mosque.<br /><span className="bg-gradient-to-r from-champagne-dark via-champagne to-emerald-700 bg-clip-text text-transparent dark:from-champagne dark:to-emerald-300">Connected.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-300">A calm, trusted place for Moradabad’s mosques, prayer times and community life. Designed to feel simple from the very first moment.</p>
          <div className="mt-9 flex flex-wrap gap-3"><Link href="/home" className="primary-button !min-h-13 !px-7 !py-4 !text-base">Enter Masjid Connect<ArrowRight size={18} /></Link><Link href="/explore" className="secondary-button !min-h-13 !px-7 !py-4 !text-base">Explore the network</Link></div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[11px] font-semibold text-slate-500"><span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-emerald-700 dark:text-champagne" />Manually verified managers</span><span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-emerald-700 dark:text-champagne" />No visitor account required</span></div>
        </div>

        <div className="relative animate-fade-up [animation-delay:120ms]">
          <div className="absolute -inset-10 -z-10 rounded-full bg-champagne/20 blur-3xl" />
          <div className="glass-card rounded-[40px] p-4 shadow-2xl sm:p-5">
            <div className="rounded-[31px] bg-emerald-950 p-6 text-white sm:p-8">
              <div className="flex items-center justify-between"><div className="flex items-center gap-3"><BrandMark size={44} /><div><p className="text-sm font-bold">Masjid Connect</p><p className="mt-1 text-[10px] text-white/45">Moradabad · Live community network</p></div></div><span className="rounded-full border border-champagne/25 bg-champagne/10 px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-champagne">Verified</span></div>
              <div className="mt-9 rounded-[26px] border border-white/10 bg-white/[.06] p-6 backdrop-blur-xl"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-champagne">One network</p><p className="mt-3 font-display text-3xl font-bold leading-tight">Everything your local mosque wants you to know.</p><div className="mt-6 grid grid-cols-3 gap-2">{["Azaan", "Jamaat", "Events"].map((item) => <div key={item} className="rounded-2xl bg-white/[.07] px-3 py-4 text-center"><p className="text-[10px] font-semibold text-white/55">{item}</p><p className="mt-2 text-sm font-bold">Clear</p></div>)}</div></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3"><Link href="/home" className="rounded-[22px] border border-white/10 bg-white/[.06] p-4 transition hover:bg-white/10"><Clock3 size={18} className="text-champagne" /><p className="mt-4 text-sm font-bold">Today’s prayers</p><p className="mt-1 text-[11px] text-white/45">Daily companion</p></Link><Link href="/explore" className="rounded-[22px] border border-white/10 bg-white/[.06] p-4 transition hover:bg-white/10"><MapPin size={18} className="text-champagne" /><p className="mt-4 text-sm font-bold">Explorer</p><p className="mt-1 text-[11px] text-white/45">Mosques & directions</p></Link><Link href="/manager/register" className="rounded-[22px] border border-white/10 bg-white/[.06] p-4 transition hover:bg-white/10"><ShieldCheck size={18} className="text-champagne" /><p className="mt-4 text-sm font-bold">For mosque teams</p><p className="mt-1 text-[11px] text-white/45">Manager access</p></Link></div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="page-shell pb-20 pt-4 sm:pb-28">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">Designed around you</p><h2 className="mt-3 font-display text-4xl font-bold tracking-[-.05em]">Less searching. More belonging.</h2></div><Link href="/home" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-champagne">Go to the main experience<ArrowRight size={15} /></Link></div>
      <div className="mt-9 grid gap-5 lg:grid-cols-3">{experiences.map(({ icon: Icon, eyebrow, title, text, href, label }) => <Link key={title} href={href} className="group solid-card rounded-[30px] p-7 transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-950 text-champagne"><Icon size={20} /></span><p className="eyebrow mt-7">{eyebrow}</p><h3 className="mt-2 font-display text-2xl font-bold tracking-[-.035em]">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-500">{text}</p><span className="mt-6 inline-flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-champagne">{label}<ArrowRight size={14} className="transition group-hover:translate-x-1" /></span></Link>)}</div>
    </section>

    <section className="page-shell pb-20"><div className="relative overflow-hidden rounded-[36px] bg-emerald-950 p-8 text-white sm:p-12"><div className="geo-pattern absolute inset-0" /><div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-champagne">Private by design</p><h2 className="mt-3 max-w-2xl font-display text-3xl font-bold tracking-[-.04em] sm:text-4xl">Your preferences stay yours.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-white/55">A name is all we ask at entry — no password, email, phone number or full registration. Your name and favourite mosque are stored in a restricted Google Sheet, never on public mosque pages, and are not sold.</p></div><Link href="/privacy" className="secondary-button shrink-0 !border-white/15 !bg-white/10 !text-white hover:!bg-white/15"><ArrowLeft size={15} />Read our privacy approach</Link></div></div></section>
  </div>;
}
