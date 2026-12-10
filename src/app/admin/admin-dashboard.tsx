"use client";

import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { collection, doc, getDoc, getDocs, limit, orderBy, query as firestoreQuery } from "firebase/firestore";
import { useMemo, useEffect, useState } from "react";
import {
  Activity, ArrowLeft, BadgeCheck, BarChart3, Bell, Building2, CalendarDays, ChevronRight,
  CircleAlert, ClipboardCheck, FileClock, FileSpreadsheet, Globe2, LayoutDashboard,
  LogOut, Megaphone, Menu, MonitorCheck, Search, Settings, ShieldCheck,
  SlidersHorizontal, Sparkles, UserCog, Users, X, Zap,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, db, functions, isFirebaseConfigured } from "@/lib/firebase";
import type { AdminState, AdminTab } from "./admin-types";
import { AdminSection } from "./admin-sections";
import { cn } from "@/lib/utils";
const nav: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "mosques", label: "Mosques", icon: Building2 },
  { id: "zimmedars", label: "Zimmedar verification", icon: UserCog },
  { id: "prayers", label: "Prayer monitoring", icon: MonitorCheck },
  { id: "events", label: "Events", icon: CalendarDays },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "sheets", label: "Google Sheets", icon: FileSpreadsheet },
  { id: "ads", label: "Advertisements", icon: Megaphone },
  { id: "security", label: "Security & audit", icon: ShieldCheck },
  { id: "settings", label: "Global settings", icon: Settings },
];

export default function SuperAdminDashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [state, setState] = useState<AdminState>({
    mosques: [],
    requests: [],
    mosqueEvents: [],
    globalEvents: [],
    announcements: [],
    notifications: [],
    audit: [],
    settings: { reminderDays: 3, warningDays: 7, inactiveDays: 15, reliabilityWeights: { verification: 25, freshness: 30, activity: 15, completeness: 20, events: 10 }, calculationMethod: "Karachi (Fajr 18°, Isha 18°)", asrMethod: "Hanafi", adsWeb: false, testAds: true },
  });

  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let active = true;
    async function loadProductionData() {
      try {
        const [mosqueSnap, requestSnap, mosqueEventSnap, globalEventSnap, announcementSnap, notificationSnap, auditSnap, settingsSnap] = await Promise.all([
          getDocs(firestoreQuery(collection(db!, "mosques"), orderBy("name"))),
          getDocs(firestoreQuery(collection(db!, "zimmedar_requests"), orderBy("createdAt", "desc"), limit(200))),
          getDocs(firestoreQuery(collection(db!, "mosque_events"), orderBy("date", "desc"), limit(200))),
          getDocs(firestoreQuery(collection(db!, "global_events"), orderBy("date", "desc"), limit(200))),
          getDocs(firestoreQuery(collection(db!, "announcements"), orderBy("publishedAt", "desc"), limit(200))),
          getDocs(firestoreQuery(collection(db!, "notification_logs"), orderBy("createdAt", "desc"), limit(200))),
          getDocs(firestoreQuery(collection(db!, "audit_logs"), orderBy("createdAt", "desc"), limit(300))),
          getDoc(doc(db!, "admin_settings", "global")),
        ]);
        if (!active) return;
        const mapDocs = (snap: typeof mosqueSnap) => snap.docs.map((item) => ({ id: item.id, ...serializeFirestore(item.data()) })) as never[];
        setState((current) => ({
          ...current,
          mosques: mapDocs(mosqueSnap),
          requests: mapDocs(requestSnap),
          mosqueEvents: mapDocs(mosqueEventSnap),
          globalEvents: mapDocs(globalEventSnap),
          announcements: mapDocs(announcementSnap),
          notifications: mapDocs(notificationSnap),
          audit: mapDocs(auditSnap),
          settings: settingsSnap.exists() ? { ...current.settings, ...serializeFirestore(settingsSnap.data()) } : current.settings,
        }));
      } catch (error) {
        console.error("Unable to load Super Admin data", error);
        if (active) notify("Some live records could not be loaded. Check Firestore rules, indexes and administrator claims.");
      }
    }
    loadProductionData();
    return () => { active = false; };
  }, []);

  function notify(message: string) { setToast(message); setTimeout(() => setToast(""), 5000); }
  function audit(action: string, targetType: string, targetId: string, oldValues?: Record<string, unknown>, newValues?: Record<string, unknown>) {
    setState((current) => ({ ...current, audit: [{ id: crypto.randomUUID(), actorId: "super-admin", action, targetType, targetId, oldValues, newValues, createdAt: new Date().toISOString() }, ...current.audit] }));
  }
  async function call(name: string, payload: Record<string, unknown>) {
    // Core Zimmedar administration runs through verified Next.js server
    // routes so approval does not depend on Cloud Functions billing/deployment.
    const action = name === "reviewZimmedar"
      ? { action: "review", ...payload }
      : name === "setZimmedarAccountStatus"
        ? { action: "setStatus", ...payload }
        : name === "getReviewThread"
          ? { action: "getThread", ...payload }
          : name === "sendReviewMessage"
            ? { action: "message", ...payload }
            : null;
    if (action) {
      const response = await fetch("/api/admin/zimmedar-actions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The administrator action failed.");
      return result;
    }
    if (!functions) return false;
    const callable = httpsCallable(functions, name);
    const result = await callable(payload);
    return result.data ?? true;
  }
  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    if (auth) await signOut(auth);
    router.push("/admin/login");
    router.refresh();
  }

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const mosques = state.mosques.filter((m) => `${m.name} ${m.id} ${m.locality} ${m.address}`.toLowerCase().includes(q)).map((m) => ({ type: "Mosque", title: m.name, subtitle: `${m.id} · ${m.locality}`, tab: "mosques" as AdminTab }));
    const requests = state.requests.filter((r) => `${r.fullName} ${r.email ?? ""} ${r.mobilePrivate} ${r.mosqueName}`.toLowerCase().includes(q)).map((r) => ({ type: "Zimmedar", title: r.fullName, subtitle: `${r.mosqueName} · ${r.email ?? r.mobilePrivate}`, tab: "zimmedars" as AdminTab }));
    return [...mosques, ...requests].slice(0, 8);
  }, [query, state.mosques, state.requests]);

  return <div className="min-h-screen bg-[#f2f4f1] text-ink dark:bg-[#071915] dark:text-white">
    <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col border-r bg-emerald-950 text-white transition-transform lg:translate-x-0", menuOpen ? "translate-x-0" : "-translate-x-full")}>
      <div className="flex h-[74px] items-center justify-between border-b border-white/10 px-5"><div className="[&_span]:!text-white"><Logo /></div><button className="text-white/60 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={19} /></button></div>
      <div className="mx-4 mt-4 rounded-2xl border border-champagne/20 bg-champagne/10 p-3.5"><div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.18em] text-champagne"><ShieldCheck size={13} />Super Admin</div><p className="mt-2 text-xs font-bold">Sooban Talha Technologies</p><p className="mt-0.5 text-[9px] text-white/40">Private owner workspace</p></div>
      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-5" aria-label="Super Admin modules">{nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setMenuOpen(false); setQuery(""); }} className={cn("flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[12px] font-semibold text-white/55 transition hover:bg-white/5 hover:text-white", tab === id && "bg-champagne text-emerald-950 hover:bg-champagne hover:text-emerald-950")}><Icon size={16} />{label}{id === "zimmedars" && state.requests.filter((r) => r.status === "pending").length > 0 && <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[9px]", tab === id ? "bg-emerald-950 text-white" : "bg-rose-500 text-white")}>{state.requests.filter((r) => r.status === "pending").length}</span>}</button>)}</nav>
      <div className="border-t border-white/10 p-4"><button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white/50 hover:bg-white/5 hover:text-white"><LogOut size={16} />Sign out securely</button></div>
    </aside>
    {menuOpen && <button className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
    <div className="lg:pl-[270px]"><header className="sticky top-0 z-30 flex h-[74px] items-center gap-4 border-b bg-white/85 px-4 backdrop-blur-xl dark:bg-[#0b241e]/85 sm:px-6"><button className="icon-button lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={18} /></button><div className="relative max-w-xl flex-1"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 w-full rounded-full border bg-emerald-950/[.025] pl-10 pr-4 text-xs outline-none focus:border-champagne dark:bg-white/5" placeholder="Search mosque, Mosque ID, Zimmedar, email or mobile…" />{query && <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"><X size={14} /></button>}{query && <div className="absolute left-0 right-0 top-13 z-50 mt-2 overflow-hidden rounded-2xl border bg-white shadow-2xl dark:bg-emerald-950"><div className="border-b px-4 py-2.5 text-[9px] font-bold uppercase tracking-widest text-slate-400">Global search</div>{searchResults.length ? searchResults.map((result, index) => <button key={`${result.type}-${index}`} onClick={() => { setTab(result.tab); setQuery(""); }} className="flex w-full items-center gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-emerald-950/[.025] dark:hover:bg-white/5"><span className="rounded-lg bg-emerald-950/5 px-2 py-1 text-[9px] font-bold text-emerald-800 dark:bg-white/5 dark:text-champagne">{result.type}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{result.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{result.subtitle}</span></span><ChevronRight size={14} className="text-slate-300" /></button>) : <p className="p-5 text-center text-xs text-slate-400">No matching records.</p>}</div>}</div><div className="ml-auto flex items-center gap-3"><span className={cn("hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[9px] font-bold sm:inline-flex", isFirebaseConfigured ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : "border-amber-500/20 bg-amber-50 text-amber-800")}><span className={cn("h-1.5 w-1.5 rounded-full", isFirebaseConfigured ? "bg-emerald-600" : "bg-amber-500")} />{isFirebaseConfigured ? "Firebase connected" : "Configuration required"}</span><div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-950 text-xs font-bold text-champagne dark:bg-champagne dark:text-emerald-950">ST</div></div></header>
      <main className="p-4 sm:p-6 lg:p-8"><div className="mx-auto max-w-[1500px]">{!isFirebaseConfigured && <div className="mb-6 flex gap-3 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><CircleAlert size={17} className="mt-0.5 shrink-0" /><p><strong>Firebase is not configured.</strong> Add the required public Firebase environment values and redeploy. Live records and privileged actions remain unavailable.</p></div>}{toast && <div className="mb-6 flex items-center gap-2 rounded-2xl border border-emerald-600/20 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900"><BadgeCheck size={16} />{toast}</div>}<AdminSection tab={tab} state={state} setState={setState} notify={notify} audit={audit} call={call} setTab={setTab} /></div></main>
    </div>
  </div>;
}

function serializeFirestore(value: unknown): any {
  if (!value || typeof value !== "object") return value;
  if ("toDate" in value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serializeFirestore);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serializeFirestore(item)]));
}
