"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, Home, Moon, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/ramzan", label: "Ramzan", icon: Moon },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** A floating, thumb-friendly iOS-style tab bar for public mobile pages. */
export function MobileDock() {
  const pathname = usePathname();
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/manager") ||
    pathname.startsWith("/zimmedar") ||
    pathname === "/"
  ) return null;

  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 w-full overflow-hidden px-3 pb-[max(10px,env(safe-area-inset-bottom))] md:hidden"
      aria-label="Mobile navigation"
    >
      <div className="pointer-events-auto mx-auto flex w-full min-w-0 max-w-[430px] items-stretch justify-between rounded-[26px] border border-white/70 bg-white/80 p-1.5 shadow-[0_14px_44px_rgba(6,45,34,.17)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/10 dark:bg-[#0b241c]/85">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === "/explore"
            ? pathname === "/explore"
            : pathname === href || (href !== "/home" && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[58px] min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-1 rounded-[20px] px-0.5 text-[10px] font-medium text-slate-400 transition active:scale-[.96] min-[380px]:text-[11px] dark:text-slate-500",
                active && "text-emerald-900 dark:text-champagne",
              )}
            >
              {active && <span className="absolute inset-x-2 inset-y-1 rounded-[18px] bg-emerald-950/[.055] dark:bg-white/[.07]" />}
              <Icon size={21} strokeWidth={active ? 2.35 : 1.8} className="relative z-10" />
              <span className={cn("relative z-10 truncate leading-none", active && "font-semibold")}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
