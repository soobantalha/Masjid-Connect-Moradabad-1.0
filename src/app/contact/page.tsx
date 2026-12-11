import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Building2, Globe2, Mail, MessageSquareText, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/logo";
import { SITE_CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `Contact ${SITE_CONTACT.company} about Masjid Connect Moradabad, mosque verification, privacy and partnerships.`,
  alternates: { canonical: "/contact" },
};

const topics = [
  "Mosque verification and authorised manager access",
  "Corrections to a mosque profile or prayer-time record",
  "Privacy, visitor-data and account-recovery requests",
  "Responsible partnerships and product feedback",
];

export default function ContactPage() {
  return <div className="page-shell pb-4 pt-7 sm:pt-10">
    <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-14">
      <div>
        <p className="eyebrow">Contact & support</p>
        <h1 className="mt-3 font-display text-[40px] font-bold leading-[1.05] tracking-[-.055em] sm:text-6xl">Let’s keep Moradabad <span className="text-champagne-dark dark:text-champagne">connected.</span></h1>
        <p className="mt-5 max-w-2xl text-[16px] leading-8 text-slate-500">Write to the team behind Masjid Connect. Please include the mosque name or public page link when your message concerns a listing, and never send passwords or private verification documents by email.</p>
        <div className="mt-7 flex flex-col gap-3 min-[430px]:flex-row">
          <a href={`mailto:${SITE_CONTACT.email}`} className="primary-button !min-h-[54px] !px-6"><Mail size={17} />Email the team</a>
          <a href={SITE_CONTACT.website} target="_blank" rel="noreferrer" className="secondary-button !min-h-[54px] !px-6"><Globe2 size={17} />Visit our website<ArrowUpRight size={15} /></a>
        </div>
      </div>
      <div className="glass-card relative overflow-hidden rounded-[30px] p-7 sm:p-9">
        <div className="geo-pattern absolute inset-0 opacity-50" />
        <div className="relative">
          <BrandMark size={72} />
          <p className="eyebrow mt-6">The team behind the product</p>
          <h2 className="mt-2 font-display text-[27px] font-bold leading-tight tracking-[-.035em]">{SITE_CONTACT.company}</h2>
          <p className="mt-3 text-[15px] leading-7 text-slate-500">Masjid Connect Moradabad is designed and developed with a focus on trustworthy local information, respectful privacy and accessible community technology.</p>
          <div className="mt-6 space-y-2.5 border-t pt-5">
            <a href={`mailto:${SITE_CONTACT.email}`} className="flex min-h-11 items-center gap-3 break-all text-[14px] font-semibold text-emerald-800 hover:text-emerald-950 dark:text-champagne"><Mail size={17} className="shrink-0" />{SITE_CONTACT.email}</a>
            <a href={SITE_CONTACT.website} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-3 break-all text-[14px] font-semibold text-emerald-800 hover:text-emerald-950 dark:text-champagne"><Globe2 size={17} className="shrink-0" />{SITE_CONTACT.websiteLabel}<ArrowUpRight size={14} /></a>
          </div>
        </div>
      </div>
    </section>

    <section className="mt-14 grid gap-5 sm:mt-20 lg:grid-cols-[1.1fr_.9fr]">
      <div className="solid-card rounded-[28px] p-6 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-[17px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><MessageSquareText size={21} /></span>
        <h2 className="mt-5 font-display text-[25px] font-bold">What can we help with?</h2>
        <ul className="mt-5 space-y-3">
          {topics.map((topic) => <li key={topic} className="flex items-start gap-3 rounded-[18px] border bg-white/50 p-4 text-[14px] leading-6 text-slate-600 dark:bg-white/[.025] dark:text-slate-300"><BadgeCheck size={18} className="mt-1 shrink-0 text-emerald-700 dark:text-champagne" />{topic}</li>)}
        </ul>
      </div>
      <div className="space-y-5">
        <div className="rounded-[28px] bg-emerald-950 p-6 text-white sm:p-8">
          <ShieldCheck size={25} className="text-champagne" />
          <h2 className="mt-4 font-display text-[22px] font-bold">Privacy comes first</h2>
          <p className="mt-3 text-[14px] leading-7 text-white/60">Public mosque profiles never show manager or mosque phone numbers. Operational contact details are restricted to the authorised owner/team. Visitors never need to provide a phone number.</p>
        </div>
        <div className="solid-card rounded-[28px] p-6 sm:p-8">
          <Building2 size={23} className="text-champagne-dark dark:text-champagne" />
          <h2 className="mt-4 font-display text-[21px] font-bold">Mosque committee?</h2>
          <p className="mt-2 text-[14px] leading-7 text-slate-500">Manager access requires independent verification. Start with the secure request form rather than emailing private identity documents.</p>
          <Link href="/manager/register" className="mt-5 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-emerald-800 dark:text-champagne">Request verification<ArrowUpRight size={15} /></Link>
        </div>
      </div>
    </section>

    <p className="mt-10 text-center text-[13px] font-medium text-slate-400">{SITE_CONTACT.developedBy}</p>
  </div>;
}
