"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { httpsCallable } from "firebase/functions";
import { functions, isFirebaseConfigured } from "@/lib/firebase";
import { readLocalVisitorProfile } from "@/lib/visitor-profile";

const TAB_COUNTS_KEY = "mcm-tab-counts-v1";
const ACTIVITY_SESSION_KEY = "mcm-activity-session-v1";
const LEGACY_PAGE_VIEW_KEY = "mcm-page-view-recorded";

function sectionForPath(pathname: string) {
  if (pathname === "/") return "Welcome";
  if (pathname === "/home") return "Home";
  if (pathname === "/explore") return "Explore";
  if (pathname === "/mosques") return "Mosque Directory";
  if (pathname.startsWith("/mosques/")) return "Mosque Profile";
  if (pathname === "/events") return "Events";
  if (pathname === "/ramzan") return "Ramzan & Eid";
  if (pathname === "/about") return "About";
  if (pathname === "/settings") return "Settings";
  if (pathname === "/privacy") return "Privacy Policy";
  if (pathname === "/terms") return "Terms of Use";
  if (pathname === "/contact") return "Contact";
  return "Other";
}

function readCounts(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(TAB_COUNTS_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, number] => (
        typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] > 0
      )),
    );
  } catch {
    return {};
  }
}

/**
 * Lightweight first-party product analytics. Aggregate Firebase analytics stays
 * optional; the private visitor workbook receives section-level counts only.
 */
export function VisitorAnalytics() {
  const pathname = usePathname() ?? "/";
  const lastSent = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_ENABLE_VISITOR_ANALYTICS !== "true") return;
    if (!isFirebaseConfigured || !functions) return;
    if (sessionStorage.getItem(LEGACY_PAGE_VIEW_KEY)) return;
    let installationId = localStorage.getItem("mcm-installation-id");
    if (!installationId) {
      installationId = crypto.randomUUID();
      localStorage.setItem("mcm-installation-id", installationId);
    }
    const record = httpsCallable(functions, "recordVisitorEvent");
    record({
      eventName: "page_view",
      path: location.pathname,
      installationId,
      date: new Date().toISOString().slice(0, 10),
    }).then(() => sessionStorage.setItem(LEGACY_PAGE_VIEW_KEY, "1")).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (pathname.startsWith("/admin") || pathname.startsWith("/manager") || pathname.startsWith("/zimmedar")) return;
    let cancelled = false;
    let attempts = 0;

    const send = () => {
      if (cancelled) return;
      const profile = readLocalVisitorProfile();
      if (!profile?.id) {
        // The welcome dialog may finish just after this page mounts.
        if (attempts++ < 8) window.setTimeout(send, 1500);
        return;
      }
      const section = sectionForPath(pathname);
      const dedupeKey = `${profile.id}|${pathname}`;
      if (lastSent.current?.key === dedupeKey && Date.now() - lastSent.current.at < 5000) return;
      lastSent.current = { key: dedupeKey, at: Date.now() };
      const counts = readCounts();
      counts[section] = (counts[section] ?? 0) + 1;
      localStorage.setItem(TAB_COUNTS_KEY, JSON.stringify(counts));
      const newSession = !sessionStorage.getItem(ACTIVITY_SESSION_KEY);
      if (newSession) sessionStorage.setItem(ACTIVITY_SESSION_KEY, "1");
      const mosqueMatch = pathname.match(/^\/mosques\/([^/]+)/);
      const mosqueId = mosqueMatch?.[1] ? decodeURIComponent(mosqueMatch[1]) : undefined;
      const mosqueName = mosqueId
        ? document.title.replace(/\s*[·|].*$/, "").replace(/\s*·\s*Masjid Connect.*$/i, "").trim()
        : undefined;
      void fetch("/api/visitor-activity", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: profile.id,
          tab: section,
          newSession,
          tabCounts: counts,
          ...(mosqueId ? { mosqueId } : {}),
          ...(mosqueName ? { mosqueName } : {}),
        }),
        keepalive: true,
      }).catch(() => undefined);
    };

    const timer = window.setTimeout(send, 900);
    const onProfileSaved = () => window.setTimeout(send, 350);
    window.addEventListener("mcm:visitor-profile-saved", onProfileSaved);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("mcm:visitor-profile-saved", onProfileSaved);
    };
  }, [pathname]);

  return null;
}