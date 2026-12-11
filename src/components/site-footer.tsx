"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, MapPin, ShieldCheck } from "lucide-react";
import { Logo } from "./logo";
import { SITE_CONTACT } from "@/lib/site";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin") || pathname.startsWith("/manager/dashboard")) return null;
  return (
    <footer className="mt-16 border-t bg-emerald-950 pb-28 text-white md:pb-0">
      <div className="page-shell grid gap-9 py-11 md:grid-cols-[1.35fr_1fr_1fr] md:py-14">
        <div>
          <div className="[&_span]:!text-white"><Logo /></div>
          <p className="mt-5 max-w-sm text-[15px] leading-7 text-white/60">Connecting mosques and communities with respectful, reliable and accessible local information.</p>
          <p className="mt-4 flex items-center gap-2 text-[13px] text-champagne"><MapPin size={15} />Moradabad, Uttar Pradesh</p>
        </div>
        <div>
          <h3 className="text-[12px] font-bold uppercase tracking-[.16em] text-champagne">Explore</h3>
          <div className="mt-4 flex flex-col items-start gap-1 text-[15px] text-white/70">
            <FooterLink href="/home">Main experience</FooterLink>
            <FooterLink href="/explore">Explore the network</FooterLink>
            <FooterLink href="/mosques">Mosque directory</FooterLink>
            <FooterLink href="/events">Community events</FooterLink>
            <FooterLink href="/manager/register">Request Manager access</FooterLink>
            <FooterLink href="/about">About the network</FooterLink>
            <FooterLink href="/ramzan">Ramzan & Eid</FooterLink>
            <FooterLink href="/contact">Contact & support</FooterLink>
          </div>
        </div>
        <div>
          <h3 className="text-[12px] font-bold uppercase tracking-[.16em] text-champagne">Trust & privacy</h3>
          <div className="mt-4 flex flex-col items-start gap-1 text-[15px] text-white/70">
            <FooterLink href="/privacy">Privacy policy</FooterLink>
            <FooterLink href="/terms">Terms of use</FooterLink>
            <FooterLink href="/settings">Visitor preferences</FooterLink>
            <FooterLink href="/advertising-disclosure">Advertising disclosure</FooterLink>
            <FooterLink href="/admin">Administration</FooterLink>
          </div>
          <p className="mt-5 flex items-start gap-2 text-[13px] leading-6 text-white/45"><ShieldCheck size={16} className="mt-1 shrink-0 text-champagne" />Private manager and administrator areas are access-controlled. Phone numbers are never shown publicly.</p>
          <div className="mt-4 flex flex-col items-start gap-1 text-[13px] text-white/60"><a href={`mailto:${SITE_CONTACT.email}`} className="inline-flex min-h-11 items-center break-all hover:text-white">{SITE_CONTACT.email}</a><a href={SITE_CONTACT.website} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center hover:text-white">{SITE_CONTACT.websiteLabel}</a></div>
        </div>
      </div>
      <div className="border-t border-white/10"><div className="page-shell flex flex-col gap-2 py-5 text-[12px] leading-5 text-white/45 sm:flex-row sm:items-center sm:justify-between"><span>© 2026 Sooban Talha Technologies. All rights reserved.</span><span>No visitor account required</span></div></div>
    </footer>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="group inline-flex min-h-11 items-center gap-1.5 py-1 hover:text-white">{children}<ArrowUpRight size={13} className="opacity-0 transition group-hover:opacity-60" /></Link>;
}
