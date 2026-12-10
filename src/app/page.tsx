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
    text: "Verified profiles, facilities, directions, announcements and local events in one calm directory.",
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
      <div className="geo-pattern pointer-events-none absolute inset-0 opacity-40" />
      <div className="page-shell relative grid items-center gap-10 pb-14 pt-9 sm:pt-14 lg:grid-cols-[1.02fr_.98fr] lg:pb-24 lg:pt-20">
        <div className="animate-fade-up">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-champagne/35 bg-white/70 px-3.5 py-2 text-[12px] font-semibold text-champagne-dark shadow-sm backdrop-blur-xl dark:bg-white/[.05] dark:text-champagne"><Sparkles size={14} /><span className="truncate"><VisitorGreeting /></span></div>
          <h1 className="mt-6 max-w-3xl font-display text-[46px] font-bold leading-[1.01] tracking-[-.06em] text-emerald-950 dark:text-white sm:text-7xl lg:text-[78px]">Your mosque.<br /><span className="bg-gradient-to-r from-champagne-dark via-champagne to-emerald-700 bg-clip-text text-transparent dark:from-champagne dark:to-emerald-300">Connected.</span></h1>
          <p className="mt-5 max-w-xl text-[17px] leading-8 text-slate-600 dark:text-slate-300">A calm, trusted place for Moradabad’s mosques, prayer times and community life. Clear from the very first moment.</p>
          <div className="mt-7 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:flex">
            <Link href="/home" className="primary-button !min-h-[56px] !px-7 !text-[16px]">Enter Masjid Connect<ArrowRight size={18} /></Link>
            <Link href="/explore" className="secondary-button !min-h-[56px] !px-7 !text-[16px]">Explore mosques</Link>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2.5 text-[13px] font-medium text-slate-500">
            <span className="flex items-center gap-1.5"><ShieldCheck size={16} className="text-emerald-700 dark:text-champagne" />Manually verified managers</span>
            <span className="flex items-center gap-1.5"><BadgeCheck size={16} className="text-emerald-700 dark:text-champagne" />No visitor account required</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[470px] animate-fade-up [animation-delay:100ms]">
          <div className="absolute -inset-8 -z-10 rounded-full bg-champagne/20 blur-3xl" />
          <div className="rounded-[38px] border border-white/70 bg-white/60 p-2.5 shadow-[0_30px_90px_rgba(7,44,33,.18)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/[.06]">
            <div className="overflow-hidden rounded-[31px] bg-[#f5f6f3] dark:bg-[#071711]">
              <div className="bg-emerald-950 px-5 pb-7 pt-6 text-white sm:px-6">
                <div className="flex items-center justify-between"><div className="flex items-center gap-3"><BrandMark size={40} /><div><p className="text-[15px] font-bold">Masjid Connect</p><p className="mt-0.5 text-[12px] text-white/50">Moradabad · Community network</p></div></div><span className="rounded-full border border-champagne/25 bg-champagne/10 px-3 py-1.5 text-[11px] font-bold text-champagne">Verified</span></div>
                <div className="mt-6 rounded-[24px] border border-white/10 bg-white/[.07] p-5 backdrop-blur-xl">
                  <p className="text-[11px] font-bold uppercase tracking-[.16em] text-champagne">One network</p>
                  <p className="mt-2 font-display text-[26px] font-bold leading-[1.14] tracking-[-.035em]">Everything your local mosque wants you to know.</p>
                  <div className="mt-5 grid grid-cols-3 gap-2">{["Azaan", "Jamaat", "Events"].map((item) => <div key={item} className="rounded-[15px] bg-white/[.08] px-2 py-3.5 text-center"><p className="text-[11px] font-medium text-white/55">{item}</p><p className="mt-1 text-[14px] font-bold">Clear</p></div>)}</div>
                </div>
              </div>
              <div className="grid gap-2.5 p-3 sm:grid-cols-3">
                <PreviewLink href="/home" icon={Clock3} title="Today’s prayers" text="Daily companion" />
                <PreviewLink href="/explore" icon={MapPin} title="Explorer" text="Mosques & directions" />
                <PreviewLink href="/manager/register" icon={ShieldCheck} title="For mosque teams" text="Manager access" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="page-shell pb-16 sm:pb-24">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">Designed around you</p><h2 className="section-title mt-2">Less searching. More belonging.</h2></div><Link href="/home" className="inline-flex min-h-11 items-center gap-2 text-[15px] font-bold text-emerald-800 dark:text-champagne">Go to the main experience<ArrowRight size={16} /></Link></div>
      <div className="mt-7 grid gap-4 lg:grid-cols-3">{experiences.map(({ icon: Icon, eyebrow, title, text, href, label }) => <Link key={title} href={href} className="group solid-card rounded-[26px] p-6 transition duration-300 hover:-translate-y-1"><span className="flex h-[50px] w-[50px] items-center justify-center rounded-[16px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Icon size={21} /></span><p className="eyebrow mt-6">{eyebrow}</p><h3 className="mt-2 font-display text-[23px] font-bold tracking-[-.035em]">{title}</h3><p className="mt-3 text-[15px] leading-7 text-slate-500">{text}</p><span className="mt-5 inline-flex min-h-10 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">{label}<ArrowRight size={15} className="transition group-hover:translate-x-1" /></span></Link>)}</div>
    </section>

    <section className="page-shell pb-16 sm:pb-24"><div className="relative overflow-hidden rounded-[30px] bg-emerald-950 p-6 text-white sm:p-10 lg:p-12"><div className="geo-pattern absolute inset-0" /><div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">Private by design</p><h2 className="mt-3 max-w-2xl font-display text-[29px] font-bold leading-[1.12] tracking-[-.04em] sm:text-4xl">Your preferences stay yours.</h2><p className="mt-4 max-w-2xl text-[15px] leading-7 text-white/65">A name is all we ask at entry — no password, email, phone number or full registration. Your name and favourite mosque are stored in a restricted Google Sheet, never on public mosque pages, and are not sold.</p></div><Link href="/privacy" className="secondary-button shrink-0 !border-white/15 !bg-white/10 !text-white hover:!bg-white/15"><ArrowLeft size={16} />Our privacy approach</Link></div></div></section>
  </div>;
}

function PreviewLink({ href, icon: Icon, title, text }: { href: string; icon: typeof Clock3; title: string; text: string }) {
  return <Link href={href} className="rounded-[18px] border bg-white p-3.5 transition hover:border-champagne dark:bg-white/[.05]"><Icon size={18} className="text-champagne-dark" /><p className="mt-3 text-[13px] font-bold">{title}</p><p className="mt-1 text-[11px] leading-4 text-slate-500">{text}</p></Link>;
}
