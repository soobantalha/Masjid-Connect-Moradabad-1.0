import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2.5", className)} aria-label="Masjid Connect Moradabad home">
      <Image src="/brand/mcm-icon.svg" alt="" width={42} height={42} className="rounded-[12px] shadow-sm transition group-hover:scale-[1.03]" priority />
      {!compact && (
        <span className="leading-none">
          <span className="block text-[13px] font-extrabold tracking-[.02em] text-emerald-950 dark:text-white">MASJID CONNECT</span>
          <span className="mt-1 block text-[9px] font-bold tracking-[.25em] text-champagne-dark dark:text-champagne">MORADABAD</span>
        </span>
      )}
    </Link>
  );
}

export function BrandMark({ size = 40 }: { size?: number }) {
  return <Image src="/brand/mcm-icon.svg" alt="Masjid Connect" width={size} height={size} className="rounded-[24%]" />;
}
