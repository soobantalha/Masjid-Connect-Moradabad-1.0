"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  Compass,
  Home,
  Languages,
  MapPin,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "./logo";
import { usePreferences } from "@/lib/preferences";
import { LANGUAGE_OPTIONS, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { openCommandPalette } from "./command-palette";
import { MANAGER_IDENTITY_EVENT, readManagerIdentity, type ManagerIdentity } from "@/lib/manager-identity";

const languages = LANGUAGE_OPTIONS;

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

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (isPrivate) return null;

  const toggleTheme = () => {
    const next = preferences.theme === "dark" ? "light" : "dark";
    updatePreferences({ theme: next });
  };

  const closeAnd = (callback?: () => void) => {
    setOpen(false);
    callback?.();
  };

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-emerald-950/[.06] bg-[rgba(246,247,245,.82)] pt-[env(safe-area-inset-top)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/[.07] dark:bg-[rgba(5,18,14,.82)]">
        <div className="page-shell flex h-16 items-center justify-between gap-3 sm:h-[72px]">
          <Logo />

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            <NavLink href="/home" active={pathname === "/home"}>Home</NavLink>
            <NavLink href="/explore" active={pathname === "/explore" || pathname.startsWith("/mosques")}>Explore</NavLink>
            <NavLink href="/events" active={pathname === "/events"}>{t(locale, "events")}</NavLink>
            <NavLink href="/ramzan" active={pathname === "/ramzan"}>Ramzan</NavLink>
            <NavLink href="/about" active={pathname === "/about"}>{t(locale, "about")}</NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={openCommandPalette}
              className="hidden h-11 items-center gap-2.5 rounded-[15px] border bg-white/70 px-3.5 text-[13px] font-medium text-slate-500 transition hover:border-champagne hover:text-emerald-900 dark:bg-white/[.05] dark:text-slate-300 dark:hover:text-champagne sm:flex"
              aria-label="Open quick search"
            >
              <Search size={17} />
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden rounded-md border bg-emerald-950/[.04] px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 dark:bg-white/[.05] lg:inline">⌘K</kbd>
            </button>
            <button onClick={openCommandPalette} className="icon-button sm:hidden" aria-label="Open quick search"><Search size={19} /></button>

            <div className="relative hidden sm:block">
              <button className="icon-button" onClick={() => setLanguageOpen((value) => !value)} aria-expanded={languageOpen} aria-label={t(locale, "language")}><Languages size={18} /></button>
              {languageOpen && (
                <div className="absolute right-0 top-[52px] w-48 rounded-[20px] border bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:bg-[#0c211a]/95" onMouseLeave={() => setLanguageOpen(false)}>
                  {languages.map((language) => (
                    <button
                      key={language.id}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between rounded-[14px] px-3.5 text-left text-[15px] transition hover:bg-emerald-950/[.045] dark:hover:bg-white/[.06]",
                        locale === language.id && "bg-emerald-950/[.045] font-semibold text-emerald-800 dark:bg-white/[.06] dark:text-champagne",
                      )}
                      onClick={() => { updatePreferences({ locale: language.id }); setLanguageOpen(false); }}
                    >
                      <span>{language.label}</span>
                      <span className="text-xs text-slate-400">{language.native}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button className="icon-button hidden sm:inline-flex" onClick={() => updatePreferences({ textScale: preferences.textScale === "large" ? "normal" : "large" })} aria-label={preferences.textScale === "large" ? "Use standard text size" : "Use larger text"} title={preferences.textScale === "large" ? "Standard text" : "Larger text"}><span className="text-[15px] font-bold">A{preferences.textScale === "large" ? "−" : "+"}</span></button>
            <button className="icon-button hidden sm:inline-flex" onClick={toggleTheme} aria-label={t(locale, "theme")}>
              {preferences.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {manager ? (
              <Link href="/manager/dashboard" className="primary-button hidden !min-h-11 !max-w-[210px] !rounded-[15px] !px-4 !py-2 !text-sm lg:inline-flex" title={`Signed in as ${manager.displayName}`}>
                <UserRound size={16} /><span className="truncate">{manager.displayName}</span>
              </Link>
            ) : (
              <Link href="/manager/login" className="primary-button hidden !min-h-11 !rounded-[15px] !px-5 !py-2 !text-sm lg:inline-flex">
                <UserRound size={16} />{t(locale, "signIn")}
              </Link>
            )}

            <button
              className="icon-button md:hidden"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? "Close navigation" : "Open navigation"}
              aria-expanded={open}
              aria-controls="mobile-navigation"
            >
              {open ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden" id="mobile-navigation">
          <button className="absolute inset-0 bg-emerald-950/25 backdrop-blur-sm dark:bg-black/45" aria-label="Close navigation" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 top-[calc(64px+env(safe-area-inset-top))] overflow-y-auto rounded-t-[30px] border-t bg-[rgb(var(--background))] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl animate-fade-up">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-emerald-950/15 dark:bg-white/20" />
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[.14em] text-champagne-dark dark:text-champagne">Masjid Connect</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-.035em]">Menu</h2>
              </div>
              <button className="icon-button" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={20} /></button>
            </div>

            <button
              onClick={() => closeAnd(openCommandPalette)}
              className="mb-5 flex min-h-[54px] w-full items-center gap-3 rounded-[17px] border bg-white/70 px-4 text-left text-[15px] text-slate-500 shadow-sm dark:bg-white/[.05] dark:text-slate-300"
            >
              <Search size={19} /><span>Search mosques, pages and actions</span>
            </button>

            <nav className="space-y-1.5" aria-label="Mobile navigation">
              <MobileLink href="/home" icon={Home}>Home</MobileLink>
              <MobileLink href="/explore" icon={Compass}>Explore</MobileLink>
              <MobileLink href="/mosques" icon={MapPin}>{t(locale, "directory")}</MobileLink>
              <MobileLink href="/events" icon={CalendarDays}>{t(locale, "events")}</MobileLink>
              <MobileLink href="/ramzan" icon={Moon}>Ramzan & Eid</MobileLink>
              <MobileLink href="/about" icon={ShieldCheck}>{t(locale, "about")}</MobileLink>
              <MobileLink href="/settings" icon={Settings}>Settings & preferences</MobileLink>
            </nav>

            <div className="mt-5 rounded-[22px] border bg-white/65 p-3 dark:bg-white/[.04]">
              <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-[.12em] text-slate-400">Appearance</p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => updatePreferences({ theme: "light" })} className={cn("min-h-12 rounded-[15px] border text-sm font-semibold", preferences.theme !== "dark" ? "border-champagne bg-champagne/15 text-emerald-900 dark:text-champagne" : "bg-white/50 dark:bg-white/[.03]")}><Sun size={17} className="mx-auto mb-1" />Light</button>
                <button onClick={() => updatePreferences({ theme: "dark" })} className={cn("min-h-12 rounded-[15px] border text-sm font-semibold", preferences.theme === "dark" ? "border-champagne bg-champagne/15 text-emerald-900 dark:text-champagne" : "bg-white/50 dark:bg-white/[.03]")}><Moon size={17} className="mx-auto mb-1" />Dark</button>
              </div>
            </div>

            <div className="mt-4 rounded-[22px] border bg-white/65 p-3 dark:bg-white/[.04]">
              <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-[.12em] text-slate-400">Language</p>
              <div className="grid grid-cols-2 gap-2">
                {languages.map((language) => (
                  <button
                    key={language.id}
                    onClick={() => updatePreferences({ locale: language.id })}
                    className={cn(
                      "min-h-12 rounded-[15px] border px-2 text-sm font-semibold",
                      locale === language.id ? "border-champagne bg-champagne/15 text-emerald-900 dark:text-champagne" : "bg-white/50 dark:bg-white/[.03]",
                    )}
                  >
                    {language.label}
                  </button>
                ))}
              </div>
            </div>

            {manager ? (
              <Link href="/manager/dashboard" className="mt-5 flex items-center gap-3 rounded-[22px] bg-emerald-950 p-4 text-white dark:bg-champagne dark:text-emerald-950">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10"><UserRound size={20} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{manager.displayName}</span><span className="mt-0.5 block text-xs opacity-65">Open manager dashboard</span></span>
                <ChevronRight size={18} />
              </Link>
            ) : (
              <Link href="/manager/login" className="primary-button mt-5 w-full"><UserRound size={18} />{t(locale, "signIn")}</Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-[13px] px-4 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-emerald-950/[.045] hover:text-emerald-950 dark:text-slate-300 dark:hover:bg-white/[.055] dark:hover:text-white",
        active && "bg-emerald-950/[.055] font-semibold text-emerald-950 dark:bg-white/[.07] dark:text-champagne",
      )}
    >
      {children}
    </Link>
  );
}

function MobileLink({ href, icon: Icon, children }: { href: string; icon: typeof Home; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-[56px] items-center gap-3.5 rounded-[18px] border border-transparent px-3.5 text-[16px] font-medium text-emerald-950 transition hover:border-emerald-950/[.06] hover:bg-white/70 active:scale-[.99] dark:text-white dark:hover:bg-white/[.045]">
      <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-emerald-950/[.045] text-emerald-800 dark:bg-white/[.06] dark:text-champagne"><Icon size={19} /></span>
      <span className="flex-1">{children}</span>
      <ChevronRight size={17} className="text-slate-400" />
    </Link>
  );
}
