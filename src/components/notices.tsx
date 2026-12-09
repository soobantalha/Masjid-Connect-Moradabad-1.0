"use client";

import { Info, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { isFirebaseConfigured } from "@/lib/firebase";

export function EnvironmentNotice({ compact = false }: { compact?: boolean }) {
  const [closed, setClosed] = useState(false);
  if (isFirebaseConfigured || closed) return null;
  return (
    <div className={compact ? "rounded-2xl border border-amber-600/20 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:bg-amber-400/10 dark:text-amber-100" : "border-b border-amber-600/15 bg-amber-50 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"}>
      <div className={compact ? "flex gap-2.5" : "page-shell flex items-center gap-3 py-2.5 text-xs"}>
        <Info size={15} className="mt-0.5 shrink-0" />
        <p className="flex-1 leading-5"><strong>Interactive preview:</strong> sample mosque records and local-only workflows are shown until Firebase is configured. Live authentication, publishing and notifications are not represented as operational.</p>
        {compact && <button onClick={() => setClosed(true)} aria-label="Dismiss preview notice"><X size={14} /></button>}
      </div>
    </div>
  );
}

export function PrivacyNote() {
  return <div className="flex items-start gap-3 rounded-2xl border bg-emerald-950/[.025] p-4 text-xs leading-5 text-slate-500 dark:bg-white/[.025]"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-700 dark:text-champagne" /><p>No visitor account is needed. Your favourite mosque, language and notification choices are stored on this device and are not sold or used to build an advertising profile.</p></div>;
}

export function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex items-end justify-between gap-4"><div>{eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}<h2 className="section-title">{title}</h2>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>}</div>{action}</div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="rounded-[26px] border border-dashed py-14 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-950/5 text-emerald-800 dark:bg-white/5 dark:text-champagne"><Info size={21} /></div><h3 className="mt-4 font-display font-bold">{title}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">{description}</p></div>;
}
