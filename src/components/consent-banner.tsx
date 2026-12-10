"use client";

import { useEffect, useState } from "react";
import { Cookie, X } from "lucide-react";

export const AD_CONSENT_KEY = "mcm-ad-consent-v1";

export function hasAdConsent() {
  if (typeof window === "undefined") return false;
  if (process.env.NEXT_PUBLIC_ADS_REQUIRE_CONSENT === "false") return true;
  return localStorage.getItem(AD_CONSENT_KEY) === "accepted";
}

export function ConsentBanner() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const configured = Boolean(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID) && process.env.NEXT_PUBLIC_ADS_ENABLED === "true";
    setVisible(configured && process.env.NEXT_PUBLIC_ADS_REQUIRE_CONSENT !== "false" && !localStorage.getItem(AD_CONSENT_KEY));
  }, []);
  function choose(value: "accepted" | "rejected") {
    localStorage.setItem(AD_CONSENT_KEY, value);
    window.dispatchEvent(new CustomEvent("mcm-consent-change", { detail: value }));
    setVisible(false);
  }
  if (!visible) return null;
  return <div className="fixed inset-x-4 bottom-[calc(max(10px,env(safe-area-inset-bottom))+78px)] z-[90] mx-auto max-w-3xl rounded-[26px] border bg-white/95 p-5 shadow-2xl backdrop-blur-xl dark:bg-emerald-950/95 md:bottom-5"><div className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-champagne/20 text-champagne-dark"><Cookie size={19} /></span><div className="min-w-0 flex-1"><h2 className="font-display text-base font-bold">Your advertising choices</h2><p className="mt-1 text-[14px] leading-6 text-slate-500">We use optional advertising storage to support the service. Mosque information works either way. Read our <a href="/privacy" className="font-bold underline">Privacy Policy</a> and <a href="/advertising-disclosure" className="font-bold underline">Advertising Disclosure</a>.</p><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => choose("rejected")} className="secondary-button !min-h-9 !px-4 !py-2 !text-xs">Reject optional</button><button onClick={() => choose("accepted")} className="primary-button !min-h-9 !px-4 !py-2 !text-xs">Accept advertising cookies</button></div></div><button onClick={() => setVisible(false)} className="icon-button !h-8 !w-8" aria-label="Dismiss for now"><X size={14} /></button></div></div>;
}
