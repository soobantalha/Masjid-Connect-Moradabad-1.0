"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, Languages, Menu, Moon, Search, Sun, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "./logo";
import { usePreferences } from "@/lib/preferences";
import { t, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { openCommandPalette } from "./command-palette";
import { MANAGER_IDENTITY_EVENT, readManagerIdentity, type ManagerIdentity } from "@/lib/manager-identity";

const languages: { id: Locale; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "ur", label: "اردو" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [manager, setManager] = useState<ManagerIdentity | null>(null);
  const { preferences, updatePreferences } = usePreferences();
  const locale = preferences.locale;
  const isPrivate = pathname.startsWith("/admin") || pathname.startsWith("/manager");

  useEffect(() => {
    setOpen(false);
    const syncManager = () => setManager(readManagerIdentity());
    syncManager();
    window.addEventListener(MANAGER_IDENTITY_EVENT, syncManager);
    window.addEventListener("storage", syncManager);
    return () => {
      window.removeEventListener(MANAGER_IDENTITY_EVENT, syncManager);
      window.removeEventListener("storage", syncManager);
    };
  }, [pathname]);
  if (isPrivate) return null;

  const toggleTheme = () => {
    const next = preferences.theme === "dark" ? "light" : "dark";
    updatePreferences({ theme: next });
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/50 bg-ivory/75 backdrop-blur-2xl dark:border-white/5 dark:bg-[#071915]/75">
      <div className="page-shell flex h-[74px] items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          <NavLink href="/home" active={pathname === "/home"}>Home</NavLink>
          <NavLink href="/explore" active={pathname === "/explore" || pathname.startsWith("/mosques")}>Explore</NavLink>
          <NavLink href="/events" active={pathname === "/events"}>{t(locale, "events")}</NavLink>
          <NavLink href="/about" active={pathname === "/about"}>{t(locale, "about")}</NavLink>
        </nav>
        <div className="flex items-center gap-2">
          <button onClick={openCommandPalette} className="hidden h-10 items-center gap-2 rounded-full border bg-white/50 px-3 text-xs font-semibold text-slate-500 transition hover:border-champagne hover:text-emerald-900 dark:bg-white/5 dark:hover:text-champagne sm:flex" aria-label="Open quick search"><Search size={15} /><span className="hidden lg:inline">Search</span><kbd className="hidden rounded-md border bg-emerald-950/5 px-1.5 py-0.5 text-[9px] font-bold text-slate-400 dark:bg-white/5 lg:inline">⌘K</kbd></button>
          <button onClick={openCommandPalette} className="icon-button sm:hidden" aria-label="Open quick search"><Search size={17} /></button>
          <div className="relative hidden sm:block">
            <button className="icon-button" onClick={() => setLanguageOpen((v) => !v)} aria-expanded={languageOpen} aria-label={t(locale, "language")}><Languages size={17} /></button>
            {languageOpen && (
              <div className="absolute right-0 top-12 w-40 rounded-2xl border bg-white p-1.5 shadow-xl dark:bg-emerald-950" onMouseLeave={() => setLanguageOpen(false)}>
                {languages.map((language) => (
                  <button key={language.id} className={cn("flex w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-emerald-950/5 dark:hover:bg-white/5", locale === language.id && "font-bold text-emerald-800 dark:text-champagne")} onClick={() => { updatePreferences({ locale: language.id }); setLanguageOpen(false); }}>{language.label}</button>
                ))}
              </div>
            )}
          </div>
          <button className="icon-button" onClick={toggleTheme} aria-label={t(locale, "theme")}>{preferences.theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
          {manager ? <Link href="/manager/dashboard" className="primary-button hidden !min-h-10 !max-w-[210px] !px-4 lg:inline-flex" title={`Signed in as ${manager.displayName}`}><UserRound size={15} /><span className="truncate">{manager.displayName}</span></Link> : <Link href="/manager/login" className="primary-button hidden !min-h-10 !px-4 lg:inline-flex"><UserRound size={15} />{t(locale, "signIn")}</Link>}
          <button className="icon-button md:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle navigation" aria-expanded={open}>{open ? <X size={19} /> : <Menu size={19} />}</button>
        </div>
      </div>
      {open && (
        <div className="border-t bg-ivory px-4 py-4 dark:bg-[#071915] md:hidden">
          <nav className="mx-auto flex max-w-7xl flex-col gap-1">
            <MobileLink href="/home"><Search size={17} />Home</MobileLink>
            <MobileLink href="/explore"><Compass size={17} />Explore</MobileLink>
            <MobileLink href="/mosques"><Search size={17} />{t(locale, "directory")}</MobileLink>
            <button onClick={() => { setOpen(false); openCommandPalette(); }} className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold hover:bg-emerald-950/5 dark:hover:bg-white/5"><Search size={17} />Quick search</button>
            <MobileLink href="/events"><CalendarDays size={17} />{t(locale, "events")}</MobileLink>
            <MobileLink href="/about">{t(locale, "about")}</MobileLink>
            {manager ? <MobileLink href="/manager/dashboard"><UserRound size={17} />{manager.displayName} · Manager dashboard</MobileLink> : <MobileLink href="/manager/login"><UserRound size={17} />{t(locale, "signIn")}</MobileLink>}
            <div className="mt-3 flex gap-2 border-t pt-4">
              {languages.map((language) => <button key={language.id} onClick={() => updatePreferences({ locale: language.id })} className={cn("rounded-full border px-4 py-2 text-xs", locale === language.id && "border-champagne bg-champagne/20 font-bold")}>{language.label}</button>)}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return <Link href={href} className={cn("rounded-full px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-emerald-950/5 hover:text-emerald-950 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white", active && "bg-emerald-950/5 text-emerald-950 dark:bg-white/5 dark:text-champagne")}>{children}</Link>;
}

function MobileLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold hover:bg-emerald-950/5 dark:hover:bg-white/5">{children}</Link>;
}
