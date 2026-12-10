"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, Home, MapPin, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/mosques", label: "Mosques", icon: MapPin },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** A thumb-friendly, app-style dock for the public mobile experience. */
export function MobileDock() {
  const pathname = usePathname();
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/manager") ||
    pathname.startsWith("/zimmedar") ||
    pathname === "/"
  ) return null;

  return <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(10px,env(safe-area-inset-bottom))] md:hidden" aria-label="Mobile navigation">
    <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-[26px] border border-white/60 bg-white/85 p-1.5 shadow-[0_18px_55px_rgba(6,45,34,.2)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0d2922]/85">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/explore" ? pathname === "/explore" : pathname === href || (href !== "/home" && pathname.startsWith(`${href}/`));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[20px] px-1 py-2 text-[9px] font-semibold text-slate-400 transition", active && "bg-emerald-950 text-white shadow-lg dark:bg-champagne dark:text-emerald-950")}>
          <Icon size={17} strokeWidth={active ? 2.4 : 1.9} />
          <span className="truncate">{label}</span>
        </Link>;
      })}
    </div>
  </nav>;
}