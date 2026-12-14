"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { DemoGuide } from "@/components/demo-guide";
import { readManagerIdentity } from "@/lib/manager-identity";
import { readLocalVisitorProfile } from "@/lib/visitor-profile";

const DEMO_SEEN_KEY = "mcm-guided-demo-seen-v1";

function privatePath(pathname: string) {
  return pathname.startsWith("/admin") || pathname.startsWith("/manager") || pathname.startsWith("/zimmedar");
}

function demoSeen() {
  try {
    return window.localStorage.getItem(DEMO_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

function rememberDemo() {
  try {
    window.localStorage.setItem(DEMO_SEEN_KEY, "1");
  } catch {
    // A storage-restricted browser can still use the replay button in Settings.
  }
}

/**
 * Shows the guided product tour once after the first visitor welcome, then
 * stays available from Settings. The always-on tour section was removed from
 * the home page so returning visitors are not repeatedly interrupted.
 */
export function DemoExperience() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const openOnRequest = () => setOpen(true);
    const openFromHash = () => {
      if (window.location.hash !== "#demo") return;
      setOpen(true);
      // Keep the URL clean so a refresh does not unexpectedly reopen the tour.
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener("mcm:open-demo", openOnRequest);
    window.addEventListener("hashchange", openFromHash);
    openFromHash();
    return () => {
      window.removeEventListener("mcm:open-demo", openOnRequest);
      window.removeEventListener("hashchange", openFromHash);
    };
  }, []);

  useEffect(() => {
    if (privatePath(pathname) || demoSeen() || readManagerIdentity()) return;
    if (!readLocalVisitorProfile()) return; // the welcome flow will emit below
    const timer = window.setTimeout(() => {
      rememberDemo();
      setOpen(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    function afterWelcome() {
      if (privatePath(pathname) || demoSeen() || readManagerIdentity()) return;
      rememberDemo();
      setOpen(true);
    }
    window.addEventListener("mcm:visitor-welcome-closed", afterWelcome);
    return () => window.removeEventListener("mcm:visitor-welcome-closed", afterWelcome);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return <div className="fixed inset-0 z-[95] flex items-end justify-center bg-emerald-950/55 backdrop-blur-[8px] sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="guided-demo-title">
    <button type="button" className="absolute inset-0 cursor-default" onClick={() => setOpen(false)} aria-label="Close guided demo" tabIndex={-1} />
    <div className="relative flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[30px] border border-white/20 bg-[#f5f6f3] shadow-[0_32px_100px_rgba(2,24,19,.38)] dark:bg-[#091b16] sm:rounded-[30px]">
      <div className="flex items-center justify-between gap-4 border-b border-emerald-950/10 bg-white/80 px-5 py-4 backdrop-blur-xl dark:border-white/10 dark:bg-white/[.035] sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Sparkles size={19} /></span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.17em] text-champagne-dark dark:text-champagne">Welcome tour</p>
            <h2 id="guided-demo-title" className="mt-0.5 truncate font-display text-[21px] font-bold tracking-[-.03em]">Your 2-minute guided demo</h2>
          </div>
        </div>
        <button ref={closeRef} type="button" onClick={() => setOpen(false)} className="icon-button shrink-0" aria-label="Close guided demo"><X size={18} /></button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-7 sm:py-7">
        <p className="mb-5 rounded-[16px] border border-champagne/25 bg-champagne/[.09] px-4 py-3 text-[13px] leading-6 text-slate-600 dark:text-slate-300">Choose the user or manager journey. You can replay this tour anytime from Settings → Guided demos.</p>
        <DemoGuide compact />
      </div>
      <div className="border-t border-emerald-950/10 bg-white/80 px-5 py-4 backdrop-blur-xl dark:border-white/10 dark:bg-white/[.035] sm:px-7">
        <button type="button" onClick={() => setOpen(false)} className="primary-button w-full sm:w-auto">Start exploring<ArrowRight size={17} /></button>
      </div>
    </div>
  </div>;
}

/** Small client-side launcher safe to render inside Server Components. */
export function DemoLauncher({ className, children }: { className?: string; children: React.ReactNode }) {
  return <button type="button" onClick={() => window.dispatchEvent(new Event("mcm:open-demo"))} className={className}>{children}</button>;
}
