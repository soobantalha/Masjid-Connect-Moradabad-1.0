import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Building2, Globe2, HeartHandshake, LockKeyhole, Mail, MapPinned, ShieldCheck, Smartphone } from "lucide-react";
import { BrandMark } from "@/components/logo";
import { SectionHeading } from "@/components/notices";
import { FOUNDER, SITE_CONTACT } from "@/lib/site";

export const metadata: Metadata = { title: "About", description: "The purpose, verification principles and privacy approach behind Masjid Connect Moradabad." };

export default function AboutPage() {
  return <div className="page-shell pb-4 pt-7 sm:pt-10">
    <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_.9fr] lg:gap-12">
      <div><p className="eyebrow">Our purpose</p><h1 className="mt-3 font-display text-[38px] font-bold leading-[1.07] tracking-[-.05em] sm:text-6xl">Technology in service of the <span className="text-champagne-dark dark:text-champagne">local community.</span></h1><p className="mt-5 max-w-2xl text-[16px] leading-8 text-slate-500">Masjid Connect Moradabad is a community-focused digital mosque network. It helps residents find reliable mosque information while giving mosque committees a simple, accountable way to keep their communities informed.</p></div>
      <div className="glass-card relative overflow-hidden rounded-[30px] p-7 text-center sm:p-9"><div className="geo-pattern absolute inset-0" /><div className="relative"><BrandMark size={96} /><h2 className="mt-6 font-display text-[25px] font-bold leading-snug">Connecting Mosques.<br />Connecting Communities.</h2><p className="mt-4 text-[15px] leading-7 text-slate-500">One shared, carefully governed network for Moradabad — designed to expand responsibly to neighbouring cities.</p></div></div>
    </section>

    <section className="mt-14 sm:mt-20"><SectionHeading eyebrow="Built on trust" title="Verification before access" description="Email or Google sign-in verifies account identity. It does not prove authority at a mosque. That is why every Mosque Manager request is independently reviewed." /><div className="grid gap-4 md:grid-cols-3">{[{ icon: Smartphone, title: "Verify the account", text: "The applicant verifies an email address or uses a verified Google account before the request enters the review queue." }, { icon: HeartHandshake, title: "Confirm with the mosque", text: "The Super Admin independently contacts the mosque committee and verifies the applicant’s role outside the app." }, { icon: LockKeyhole, title: "Restrict permissions", text: "Only an approved account receives a unique Mosque ID and access to that mosque’s records — never another mosque’s." }].map(({ icon: Icon, title, text }, index) => <article key={title} className="solid-card rounded-[24px] p-6"><div className="flex items-center justify-between"><span className="flex h-[50px] w-[50px] items-center justify-center rounded-[16px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Icon size={21} /></span><span className="font-display text-[32px] font-bold text-emerald-950/10 dark:text-white/10">0{index + 1}</span></div><h3 className="mt-5 font-display text-[20px] font-bold">{title}</h3><p className="mt-2 text-[15px] leading-7 text-slate-500">{text}</p></article>)}</div></section>

    <section className="mt-14 grid gap-4 sm:mt-20 md:grid-cols-2"><div className="rounded-[26px] bg-emerald-950 p-6 text-white sm:p-8"><ShieldCheck className="text-champagne" size={28} /><h2 className="mt-5 font-display text-[24px] font-bold">Privacy by restraint</h2><p className="mt-3 text-[15px] leading-7 text-white/60">Visitors need only a name, not an account. Their name and favourite mosque are never published. Mosque Manager phone numbers stay in private records. Only a contact that a mosque explicitly marks as public is displayed on its public profile.</p></div><div className="solid-card rounded-[26px] p-6 sm:p-8"><MapPinned className="text-champagne-dark" size={28} /><h2 className="mt-5 font-display text-[24px] font-bold">Lightweight by design</h2><p className="mt-3 text-[15px] leading-7 text-slate-500">Essential mosque information without unnecessary complexity. Offline daily-prayer caching and installable web access keep the experience fast and consistent.</p></div></section>

    <section id="founder" className="relative mt-14 scroll-mt-24 overflow-hidden rounded-[34px] border border-champagne/35 bg-[#071f18] text-white shadow-[0_30px_90px_rgba(3,25,18,.28)] sm:mt-20">
      <div className="geo-pattern absolute inset-0 opacity-50" />
      <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-champagne/15 blur-3xl" />
      <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />
      <div className="relative grid gap-9 p-7 sm:p-10 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start lg:gap-12 lg:p-12">
        <div className="relative overflow-hidden rounded-[28px] border border-white/15 bg-white/[.07] p-6 text-center shadow-[inset_0_1px_0_rgba(255,255,255,.08)] backdrop-blur-xl">
          <div className="mx-auto flex h-[104px] w-[104px] items-center justify-center rounded-[30px] border border-champagne/40 bg-champagne font-display text-[38px] font-bold tracking-[-.05em] text-emerald-950 shadow-[0_18px_48px_rgba(215,187,122,.2)]">ST</div>
          <p className="mt-5 text-[11px] font-bold uppercase tracking-[.19em] text-champagne">Founder’s message</p>
          <h2 className="mt-2 font-display text-[26px] font-bold leading-tight tracking-[-.035em]">{FOUNDER.name}</h2>
          <p className="mt-2 text-[14px] font-semibold leading-6 text-white/85">Founder of {FOUNDER.company}</p>
          <div className="mx-auto mt-5 h-px w-16 bg-champagne/45" />
          <p className="mt-5 text-[13px] leading-6 text-white/60">Creator of {FOUNDER.product}</p>
          <a href={FOUNDER.companyWebsite} target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] border border-white/15 bg-white/[.07] px-4 text-[13px] font-bold text-champagne transition hover:border-champagne/50 hover:bg-white/[.12]">Sooban Talha Technologies<ArrowUpRight size={15} /></a>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">A note from our founder</p>
          <p className="mt-5 font-display text-[54px] leading-none text-champagne/35" aria-hidden="true">“</p>
          <h2 className="-mt-5 max-w-3xl font-display text-[31px] font-bold leading-[1.12] tracking-[-.045em] sm:text-[42px]">Technology should make it easier to find the mosque, trust the information and join the congregation.</h2>
          <p className="mt-6 max-w-3xl text-[17px] font-medium leading-8 text-white">Assalamu alaikum — I’m Sooban Talha, founder of Sooban Talha Technologies.</p>
          <p className="mt-4 max-w-3xl text-[16px] leading-8 text-white/72">I started Masjid Connect Moradabad after seeing a simple local problem: people were still going from street to street to confirm prayer times, find a nearby mosque or hear genuine community news. We can use technology to remove that uncertainty without losing the respect and human trust that make a mosque special.</p>
          <p className="mt-4 max-w-3xl text-[16px] leading-8 text-white/72">That is why our standards are practical. Azaan and Jamaat stay separate. A calculated estimate is never presented as mosque-verified. Only a contact the mosque explicitly publishes is shown to visitors, while manager and verification numbers remain private. Every improvement should help a real person make a better-informed visit.</p>
          <p className="mt-4 max-w-3xl text-[16px] leading-8 text-white/72">Masjid Connect is a continuing responsibility, not a finished claim. We will keep listening to mosque committees, correcting what needs correcting and making the service simpler for every generation. May Allah accept this effort, keep our intentions sincere, and allow it to benefit Moradabad and beyond.</p>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {["Community before complexity", "Privacy by default", "Accuracy with accountability"].map((principle) => <div key={principle} className="rounded-[18px] border border-white/12 bg-white/[.055] px-4 py-4 text-center text-[13px] font-bold leading-5 text-champagne">{principle}</div>)}
          </div>
          <div className="mt-8 flex flex-col gap-4 border-t border-white/12 pt-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-display text-[26px] font-bold tracking-[-.025em] text-champagne">{FOUNDER.name}</p>
              <p className="mt-1.5 text-[14px] font-semibold text-white/90">Founder, {FOUNDER.company}</p>
              <p className="mt-1 text-[13px] text-white/50">Creator of {FOUNDER.product}</p>
            </div>
            <p className="max-w-[260px] text-[13px] leading-6 text-white/50 sm:text-right">Built with sincerity for Moradabad’s mosques, committees and families.</p>
          </div>
        </div>
      </div>
    </section>

    <section className="mt-14 rounded-[28px] border bg-champagne/10 p-6 text-center sm:mt-20 sm:p-9"><Building2 className="mx-auto text-champagne-dark" size={28} /><p className="eyebrow mt-4">{SITE_CONTACT.developedBy}</p><h2 className="mt-2 font-display text-[25px] font-bold">Built for Moradabad, ready to grow responsibly</h2><p className="mx-auto mt-3 max-w-xl text-[15px] leading-7 text-slate-500">Moradabad is the first city. The data model supports future expansion to Rampur, Sambhal, Amroha and beyond without creating separate databases.</p><div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/mosques" className="primary-button">Explore mosques</Link><Link href="/manager/register" className="secondary-button">Request Mosque Manager access</Link></div></section>

    <section className="mt-6 grid gap-4 md:grid-cols-2" aria-label="Contact Masjid Connect">
      <a href={`mailto:${SITE_CONTACT.email}`} className="group solid-card flex items-center gap-4 rounded-[26px] p-6 transition hover:-translate-y-0.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Mail size={20} /></span>
        <span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">Email</span><span className="mt-1 block break-all text-[15px] font-bold text-emerald-900 group-hover:text-emerald-950 dark:text-champagne">{SITE_CONTACT.email}</span></span>
        <ArrowUpRight size={17} className="ml-auto shrink-0 text-slate-300" />
      </a>
      <Link href="/privacy" className="group solid-card flex items-center gap-4 rounded-[26px] p-6 transition hover:-translate-y-0.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><ShieldCheck size={20} /></span>
        <span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">Trust & privacy</span><span className="mt-1 block break-all text-[15px] font-bold text-emerald-900 group-hover:text-emerald-950 dark:text-champagne">Read our privacy approach</span></span>
        <ArrowUpRight size={17} className="ml-auto shrink-0 text-slate-300" />
      </Link>
    </section>

    <div className="mt-10 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] text-slate-400"><span className="flex items-center gap-1.5"><BadgeCheck size={15} />Verified records</span><span className="flex items-center gap-1.5"><Globe2 size={15} />English · اردو · العربية</span></div>
  </div>;
}
