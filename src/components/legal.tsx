import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function LegalPage({ eyebrow, title, updated, children }: { eyebrow: string; title: string; updated: string; children: ReactNode }) {
  return <div className="page-shell max-w-4xl pb-8 pt-6 sm:pt-10"><Link href="/" className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={17} />Back to Masjid Connect</Link><p className="eyebrow mt-7">{eyebrow}</p><h1 className="mt-3 font-display text-[36px] font-bold leading-[1.1] tracking-[-.05em] sm:text-5xl">{title}</h1><p className="mt-4 text-[13px] text-slate-400">Last updated: {updated}</p><div className="legal-content mt-8 space-y-8 text-[16px] leading-8 text-slate-600 dark:text-slate-300">{children}</div></div>;
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-[22px] border bg-white/65 p-5 dark:bg-white/[.025] sm:p-6"><h2 className="font-display text-[21px] font-bold tracking-[-.025em] text-emerald-950 dark:text-white">{title}</h2><div className="mt-3 space-y-3 text-[15px] leading-7">{children}</div></section>;
}
