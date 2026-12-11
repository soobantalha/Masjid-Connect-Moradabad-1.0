import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Building2, Globe2, HeartHandshake, LockKeyhole, Mail, MapPinned, ShieldCheck, Smartphone } from "lucide-react";
import { BrandMark } from "@/components/logo";
import { SectionHeading } from "@/components/notices";
import { SITE_CONTACT } from "@/lib/site";

export const metadata: Metadata = { title: "About", description: "The purpose, verification principles and privacy approach behind Masjid Connect Moradabad." };

export default function AboutPage() {
  return <div className="page-shell pb-4 pt-7 sm:pt-10">
    <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_.9fr] lg:gap-12">
      <div><p className="eyebrow">Our purpose</p><h1 className="mt-3 font-display text-[38px] font-bold leading-[1.07] tracking-[-.05em] sm:text-6xl">Technology in service of the <span className="text-champagne-dark dark:text-champagne">local community.</span></h1><p className="mt-5 max-w-2xl text-[16px] leading-8 text-slate-500">Masjid Connect Moradabad is a digital mosque network created by Sooban Talha Technologies. It helps residents find reliable mosque information while giving mosque committees a simple, accountable way to keep their communities informed.</p></div>
      <div className="glass-card relative overflow-hidden rounded-[30px] p-7 text-center sm:p-9"><div className="geo-pattern absolute inset-0" /><div className="relative"><BrandMark size={96} /><h2 className="mt-6 font-display text-[25px] font-bold leading-snug">Connecting Mosques.<br />Connecting Communities.</h2><p className="mt-4 text-[15px] leading-7 text-slate-500">One shared, carefully governed network for Moradabad — designed to expand responsibly to neighbouring cities.</p></div></div>
    </section>

    <section className="mt-14 sm:mt-20"><SectionHeading eyebrow="Built on trust" title="Verification before access" description="Email or Google sign-in verifies account identity. It does not prove authority at a mosque. That is why every Mosque Manager request is independently reviewed." /><div className="grid gap-4 md:grid-cols-3">{[{ icon: Smartphone, title: "Verify the account", text: "The applicant verifies an email address or uses a verified Google account before the request enters the review queue." }, { icon: HeartHandshake, title: "Confirm with the mosque", text: "The Super Admin independently contacts the mosque committee and verifies the applicant’s role outside the app." }, { icon: LockKeyhole, title: "Restrict permissions", text: "Only an approved account receives a unique Mosque ID and access to that mosque’s records — never another mosque’s." }].map(({ icon: Icon, title, text }, index) => <article key={title} className="solid-card rounded-[24px] p-6"><div className="flex items-center justify-between"><span className="flex h-[50px] w-[50px] items-center justify-center rounded-[16px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Icon size={21} /></span><span className="font-display text-[32px] font-bold text-emerald-950/10 dark:text-white/10">0{index + 1}</span></div><h3 className="mt-5 font-display text-[20px] font-bold">{title}</h3><p className="mt-2 text-[15px] leading-7 text-slate-500">{text}</p></article>)}</div></section>

    <section className="mt-14 grid gap-4 sm:mt-20 md:grid-cols-2"><div className="rounded-[26px] bg-emerald-950 p-6 text-white sm:p-8"><ShieldCheck className="text-champagne" size={28} /><h2 className="mt-5 font-display text-[24px] font-bold">Privacy by restraint</h2><p className="mt-3 text-[15px] leading-7 text-white/60">Visitors need only a name, not an account. Their name and favourite mosque are written to a restricted Google Sheet and are never published. Mosque Manager phone numbers stay in private records and are never exposed in public mosque profiles.</p></div><div className="solid-card rounded-[26px] p-6 sm:p-8"><MapPinned className="text-champagne-dark" size={28} /><h2 className="mt-5 font-display text-[24px] font-bold">Lightweight by design</h2><p className="mt-3 text-[15px] leading-7 text-slate-500">Essential mosque information without image or document uploads. Offline daily-prayer caching, installable web access and a shared Firebase architecture keep the experience fast and consistent.</p></div></section>

    <section className="mt-14 rounded-[28px] border bg-champagne/10 p-6 text-center sm:mt-20 sm:p-9"><Building2 className="mx-auto text-champagne-dark" size={28} /><p className="eyebrow mt-4">{SITE_CONTACT.developedBy}</p><h2 className="mt-2 font-display text-[25px] font-bold">Built for Moradabad, ready to grow responsibly</h2><p className="mx-auto mt-3 max-w-xl text-[15px] leading-7 text-slate-500">Moradabad is the first city. The data model supports future expansion to Rampur, Sambhal, Amroha and beyond without creating separate databases.</p><div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/mosques" className="primary-button">Explore mosques</Link><Link href="/manager/register" className="secondary-button">Request Mosque Manager access</Link></div></section>

    <section className="mt-6 grid gap-4 md:grid-cols-2" aria-label="Contact Sooban Talha Technologies">
      <a href={`mailto:${SITE_CONTACT.email}`} className="group solid-card flex items-center gap-4 rounded-[26px] p-6 transition hover:-translate-y-0.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Mail size={20} /></span>
        <span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">Email</span><span className="mt-1 block break-all text-[15px] font-bold text-emerald-900 group-hover:text-emerald-950 dark:text-champagne">{SITE_CONTACT.email}</span></span>
        <ArrowUpRight size={17} className="ml-auto shrink-0 text-slate-300" />
      </a>
      <a href={SITE_CONTACT.website} target="_blank" rel="noreferrer" className="group solid-card flex items-center gap-4 rounded-[26px] p-6 transition hover:-translate-y-0.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Globe2 size={20} /></span>
        <span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">Website</span><span className="mt-1 block break-all text-[15px] font-bold text-emerald-900 group-hover:text-emerald-950 dark:text-champagne">{SITE_CONTACT.websiteLabel}</span></span>
        <ArrowUpRight size={17} className="ml-auto shrink-0 text-slate-300" />
      </a>
    </section>

    <div className="mt-10 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] text-slate-400"><span className="flex items-center gap-1.5"><BadgeCheck size={15} />Verified records</span><span className="flex items-center gap-1.5"><Globe2 size={15} />English · العربية</span></div>
  </div>;
}
