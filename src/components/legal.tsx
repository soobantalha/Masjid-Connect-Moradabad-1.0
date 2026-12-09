import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function LegalPage({ eyebrow, title, updated, children }: { eyebrow: string; title: string; updated: string; children: ReactNode }) {
  return <div className="page-shell max-w-4xl py-10 sm:py-14"><Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={14} />Back to Masjid Connect</Link><p className="eyebrow mt-9">{eyebrow}</p><h1 className="mt-3 font-display text-4xl font-bold tracking-[-.045em] sm:text-5xl">{title}</h1><p className="mt-4 text-xs text-slate-400">Last updated: {updated}</p><div className="legal-content mt-9 space-y-8 text-sm leading-7 text-slate-600 dark:text-slate-300">{children}</div></div>;
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) { return <section><h2 className="font-display text-xl font-bold text-emerald-950 dark:text-white">{title}</h2><div className="mt-3 space-y-3">{children}</div></section>; }
