"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    setDismissed(localStorage.getItem("mcm-install-dismissed") === "yes");
    const listener = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPromptEvent); };
    window.addEventListener("beforeinstallprompt", listener);
    return () => window.removeEventListener("beforeinstallprompt", listener);
  }, []);
  if (!prompt || dismissed) return null;
  return <div className="fixed bottom-[calc(max(10px,env(safe-area-inset-bottom))+78px)] left-4 right-4 z-50 mx-auto flex max-w-lg items-center gap-3 rounded-[22px] border bg-white/95 p-4 shadow-2xl backdrop-blur-xl dark:bg-emerald-950/95 md:bottom-5"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><Download size={18} /></div><div className="min-w-0 flex-1"><p className="text-sm font-bold">Install Masjid Connect</p><p className="text-[13px] text-slate-500">Quick access and cached daily prayer times.</p></div><button className="primary-button !min-h-9 !px-4 !py-2 !text-xs" onClick={async () => { await prompt.prompt(); setPrompt(null); }}>Install</button><button className="icon-button !h-8 !w-8" onClick={() => { localStorage.setItem("mcm-install-dismissed", "yes"); setDismissed(true); }} aria-label="Dismiss install prompt"><X size={14} /></button></div>;
}
