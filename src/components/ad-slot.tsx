"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { hasAdConsent } from "./consent-banner";

export function AdSlot({ slot, format = "horizontal", className = "" }: { slot: string; format?: "horizontal" | "rectangle"; className?: string }) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;
  const enabled = Boolean(client) && process.env.NEXT_PUBLIC_ADS_ENABLED === "true";
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    setConsent(hasAdConsent());
    const listener = () => setConsent(hasAdConsent());
    window.addEventListener("mcm-consent-change", listener);
    return () => window.removeEventListener("mcm-consent-change", listener);
  }, []);
  if (!enabled) {
    if (process.env.NODE_ENV === "development") {
      return <aside className={`flex min-h-20 items-center justify-center rounded-2xl border border-dashed text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400 ${className}`} aria-label="Advertisement placeholder">Advertisement · disabled until AdSense approval</aside>;
    }
    return null;
  }
  if (!consent) return null;
  return <aside className={className} aria-label="Advertisement">
    <Script id="mcm-adsense-library" async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`} crossOrigin="anonymous" strategy="afterInteractive" />
    <ins className="adsbygoogle block" style={{ display: "block", minHeight: format === "horizontal" ? 90 : 250 }} data-ad-client={client} data-ad-slot={slot} data-ad-format={format === "horizontal" ? "horizontal" : "rectangle"} data-full-width-responsive="true" />
    <Script id={`adsense-${slot}`} strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: "(adsbygoogle = window.adsbygoogle || []).push({});" }} />
  </aside>;
}

declare global { interface Window { adsbygoogle?: unknown[] } }
