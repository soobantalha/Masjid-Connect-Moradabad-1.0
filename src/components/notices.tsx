"use client";

import { Info, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { isFirebaseConfigured } from "@/lib/firebase";

export function EnvironmentNotice({ compact = false }: { compact?: boolean }) {
  const [closed, setClosed] = useState(false);
  if (isFirebaseConfigured || closed) return null;
  return (
    <div className={compact ? "rounded-[18px] border border-amber-600/20 bg-amber-50 px-4 py-3.5 text-[14px] text-amber-950 dark:bg-amber-400/10 dark:text-amber-100" : "border-b border-amber-600/15 bg-amber-50 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"}>
      <div className={compact ? "flex gap-3" : "page-shell flex items-center gap-3 py-3 text-[14px]"}>
        <Info size={17} className="mt-0.5 shrink-0" />
        <p className="flex-1 leading-6"><strong>Firebase configuration required:</strong> add the four public Firebase web values and redeploy. Public records and authentication stay disabled until the connection is valid.</p>
        {compact && <button className="min-h-8 min-w-8" onClick={() => setClosed(true)} aria-label="Dismiss configuration notice"><X size={16} /></button>}
      </div>
    </div>
  );
}

export function PrivacyNote() {
  return <div className="flex items-start gap-3.5 rounded-[20px] border bg-emerald-950/[.025] p-4 text-[14px] leading-6 text-slate-500 dark:bg-white/[.025]"><ShieldCheck size={19} className="mt-0.5 shrink-0 text-emerald-700 dark:text-champagne" /><p>No password or visitor account is needed. Your name and favourite mosque help personalise this service and are never shown publicly. Theme and text-size choices stay on this device. Nothing is sold or used for an advertising profile.</p></div>;
}

export function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex items-end justify-between gap-4"><div className="min-w-0">{eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}<h2 className="section-title">{title}</h2>{description && <p className="mt-2.5 max-w-2xl text-[15px] leading-7 text-slate-500 dark:text-slate-400">{description}</p>}</div>{action}</div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="rounded-[24px] border border-dashed px-6 py-14 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-emerald-950/[.055] text-emerald-800 dark:bg-white/5 dark:text-champagne"><Info size={23} /></div><h3 className="mt-4 font-display text-[19px] font-bold">{title}</h3><p className="mx-auto mt-2 max-w-sm text-[15px] leading-6 text-slate-500">{description}</p></div>;
}
