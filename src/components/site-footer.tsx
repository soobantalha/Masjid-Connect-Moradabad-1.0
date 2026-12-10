"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./logo";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin") || pathname.startsWith("/manager/dashboard")) return null;
  return (
    <footer className="mt-20 border-t bg-emerald-950 text-white">
      <div className="page-shell grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="[&_span]:!text-white"><Logo /></div>
          <p className="mt-5 max-w-sm text-sm leading-7 text-white/60">Connecting mosques and communities with respectful, reliable and accessible local information.</p>
          <p className="mt-4 text-xs text-champagne">مورadabad · Connecting Mosques. Connecting Communities.</p>
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-[.18em] text-champagne">Explore</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-white/70"><Link href="/home" className="hover:text-white">Main experience</Link><Link href="/explore" className="hover:text-white">Explore the network</Link><Link href="/mosques" className="hover:text-white">Mosque directory</Link><Link href="/events" className="hover:text-white">Community events</Link><Link href="/manager/register" className="hover:text-white">Request Mosque Manager access</Link><Link href="/about" className="hover:text-white">About the network</Link></div>
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-[.18em] text-champagne">Trust & privacy</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-white/70"><Link href="/privacy" className="hover:text-white">Privacy policy</Link><Link href="/terms" className="hover:text-white">Terms of use</Link><Link href="/settings" className="hover:text-white">Visitor preferences</Link><Link href="/advertising-disclosure" className="hover:text-white">Advertising disclosure</Link><Link href="/admin" className="hover:text-white">Private administration</Link></div>
        </div>
      </div>
      <div className="border-t border-white/10"><div className="page-shell flex flex-col gap-2 py-5 text-[11px] text-white/45 sm:flex-row sm:items-center sm:justify-between"><span>© 2026 Sooban Talha Technologies. All rights reserved.</span><span>Moradabad, Uttar Pradesh, India · No visitor account required</span></div></div>
    </footer>
  );
}
