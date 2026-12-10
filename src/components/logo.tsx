import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("group inline-flex min-h-11 items-center gap-2.5", className)} aria-label="Masjid Connect Moradabad home">
      <Image src="/brand/mcm-icon.svg" alt="" width={42} height={42} className="rounded-[13px] shadow-sm transition duration-300 group-hover:scale-[1.03]" priority />
      {!compact && (
        <span className="leading-none">
          <span className="block text-[14px] font-extrabold tracking-[.015em] text-emerald-950 dark:text-white">MASJID CONNECT</span>
          <span className="mt-1.5 block text-[10px] font-bold tracking-[.24em] text-champagne-dark dark:text-champagne">MORADABAD</span>
        </span>
      )}
    </Link>
  );
}

export function BrandMark({ size = 40 }: { size?: number }) {
  return <Image src="/brand/mcm-icon.svg" alt="Masjid Connect" width={size} height={size} className="rounded-[24%] shadow-sm" />;
}
