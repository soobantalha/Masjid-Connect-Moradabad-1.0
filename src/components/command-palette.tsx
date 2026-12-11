"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Clock3, Compass, CornerDownLeft, MapPin, Moon, Search, Settings, ShieldCheck } from "lucide-react";

const OPEN_EVENT = "mcm:open-command";

type MosqueResult = { id: string; name: string; locality: string };

const actions = [
  { title: "Today’s prayer times", subtitle: "Open your daily companion", href: "/home", icon: Clock3 },
  { title: "Explore the mosque network", subtitle: "Search, map and verified mosque profiles", href: "/explore", icon: Compass },
  { title: "Browse mosque directory", subtitle: "Filter by locality or distance", href: "/mosques", icon: MapPin },
  { title: "Community events", subtitle: "Mosque programmes and city events", href: "/events", icon: CalendarDays },
  { title: "Ramzan & Eid", subtitle: "Coming-soon features and the Eid namaz guide", href: "/ramzan", icon: Moon },
  { title: "Contact & support", subtitle: "Email Sooban Talha Technologies", href: "/contact", icon: ShieldCheck },
  { title: "Visitor settings", subtitle: "Name, favourite mosque, language and privacy", href: "/settings", icon: Settings },
  { title: "Request Mosque Manager access", subtitle: "Verified access for mosque committees", href: "/manager/register", icon: ShieldCheck },
];

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mosques, setMosques] = useState<MosqueResult[]>([]);
  const [loaded, setLoaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    }
    function show() { setOpen(true); }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    if (!loaded) {
      fetch("/api/public/mosques", { cache: "no-store" })
        .then((response) => response.json())
        .then((result) => {
          if (Array.isArray(result.mosques)) setMosques(result.mosques);
          setLoaded(true);
        })
        .catch(() => setLoaded(true));
    }
    return () => { window.clearTimeout(timer); document.body.style.overflow = previous; };
  }, [open, loaded]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchingActions = q
      ? actions.filter((item) => `${item.title} ${item.subtitle}`.toLowerCase().includes(q))
      : actions;
    const matchingMosques = q
      ? mosques.filter((item) => `${item.name} ${item.locality}`.toLowerCase().includes(q)).slice(0, 6)
      : [];
    return { actions: matchingActions, mosques: matchingMosques };
  }, [mosques, query]);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  function firstResult() {
    const firstMosque = results.mosques[0];
    if (firstMosque) return go(`/mosques/${firstMosque.id}`);
    const firstAction = results.actions[0];
    if (firstAction) go(firstAction.href);
  }

  if (!open) return null;

  return <div className="fixed inset-0 z-[90] flex items-start justify-center bg-emerald-950/45 px-3 pt-[8vh] sm:px-4 sm:pt-[12vh] backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Quick search" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
    <div className="w-full max-w-2xl overflow-hidden rounded-[24px] sm:rounded-[28px] border border-white/50 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0d2922]/95">
      <div className="flex items-center gap-3 border-b px-5 py-4">
        <Search size={19} className="text-slate-400" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") firstResult(); }}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400"
          placeholder="Search mosques, prayer times, events or settings…"
          aria-label="Search Masjid Connect"
        />
        <kbd className="hidden rounded-lg border bg-slate-50 px-2 py-1 text-[12px] font-semibold text-slate-400 dark:bg-white/5 sm:block">ESC</kbd>
      </div>
      <div className="max-h-[58vh] overflow-y-auto p-2">
        {results.mosques.length > 0 && <div className="px-3 pb-1 pt-3"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-slate-400">Verified mosques</p></div>}
        {results.mosques.map((mosque) => <button key={mosque.id} onClick={() => go(`/mosques/${mosque.id}`)} className="flex w-full items-center gap-3 min-h-[64px] rounded-[18px] px-3 py-3 text-left transition hover:bg-emerald-950/[.045] dark:hover:bg-white/5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-950 text-champagne"><MapPin size={16} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{mosque.name}</span><span className="mt-0.5 block text-[13px] text-slate-400">{mosque.locality}, Moradabad</span></span><ArrowRight size={15} className="text-slate-300" /></button>)}
        <div className="px-3 pb-1 pt-3"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-slate-400">Quick actions</p></div>
        {results.actions.map(({ title, subtitle, href, icon: Icon }) => <button key={href} onClick={() => go(href)} className="flex w-full items-center gap-3 min-h-[64px] rounded-[18px] px-3 py-3 text-left transition hover:bg-emerald-950/[.045] dark:hover:bg-white/5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-950/5 text-emerald-800 dark:bg-white/5 dark:text-champagne"><Icon size={16} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{title}</span><span className="mt-0.5 block truncate text-[13px] text-slate-400">{subtitle}</span></span><ArrowRight size={15} className="text-slate-300" /></button>)}
        {results.actions.length === 0 && results.mosques.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-400">No matching mosques or actions.</p>}
      </div>
      <div className="flex items-center justify-between border-t px-5 py-3 text-[12px] text-slate-400"><span>Search verified records only</span><span className="flex items-center gap-1.5"><CornerDownLeft size={11} />Open first result</span></div>
    </div>
  </div>;
}
