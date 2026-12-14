"use client";

import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { useMemo, useEffect, useState } from "react";
import {
  Activity, ArrowLeft, BadgeCheck, BarChart3, Bell, Building2, CalendarDays, ChevronRight,
  CircleAlert, ClipboardCheck, Database, FileClock, FileSpreadsheet, Globe2, LayoutDashboard,
  LogOut, Megaphone, Menu, MonitorCheck, RefreshCw, Search, Settings, ShieldCheck,
  SlidersHorizontal, Sparkles, UserCog, Users, UsersRound, X, Zap,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import type { AdminState, AdminTab } from "./admin-types";
import { AdminSection } from "./admin-sections";
import { useAdmin } from "./admin-context";
import { adminRoleLabel, canAdmin, type AdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
type NavItem = { id: AdminTab; label: string; icon: typeof LayoutDashboard; permissions?: AdminPermission[]; superOnly?: boolean };
const nav: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "mosques", label: "Mosques", icon: Building2, permissions: ["manage_mosques", "verify_mosques", "manage_content", "manage_prayers"] },
  { id: "zimmedars", label: "Manager verification", icon: UserCog, permissions: ["verify_mosques"] },
  { id: "team", label: "Team & access", icon: UsersRound, superOnly: true },
  { id: "prayers", label: "Prayer monitoring", icon: MonitorCheck, permissions: ["manage_prayers"] },
  { id: "events", label: "Events", icon: CalendarDays, permissions: ["manage_content"] },
  { id: "announcements", label: "Announcements", icon: Megaphone, permissions: ["manage_content"] },
  { id: "notifications", label: "Notifications", icon: Bell, permissions: ["manage_notifications"] },
  { id: "analytics", label: "Analytics", icon: BarChart3, permissions: ["view_reports"] },
  { id: "sheets", label: "Google Sheets", icon: FileSpreadsheet, superOnly: true },
  { id: "ads", label: "Advertisements", icon: Megaphone, permissions: ["manage_settings"] },
  { id: "security", label: "Security & audit", icon: ShieldCheck, superOnly: true },
  { id: "firebase", label: "Firebase & storage", icon: Database, superOnly: true },
  { id: "settings", label: "Global settings", icon: Settings, permissions: ["manage_settings"] },
];

export default function SuperAdminDashboard() {
  const router = useRouter();
  const admin = useAdmin();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [toastError, setToastError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dataErrors, setDataErrors] = useState<Record<string, string>>({});
  const [dataConnected, setDataConnected] = useState(false);
  const [state, setState] = useState<AdminState>({
    mosques: [],
    prayerSchedules: {},
    requests: [],
    managers: [],
    mosqueEvents: [],
    globalEvents: [],
    announcements: [],
    notifications: [],
    audit: [],
    visitorProfiles: [],
    settings: { reminderDays: 3, warningDays: 7, inactiveDays: 15, reliabilityWeights: { verification: 25, freshness: 30, activity: 15, completeness: 20, events: 10 }, calculationMethod: "Karachi (Fajr 18°, Isha 18°)", asrMethod: "Hanafi", adsWeb: false, testAds: true, autoMaghrib: true, autoMaghribJamaat: true, maghribAdjustmentMinutes: 0 },
  });

  useEffect(() => {
    let active = true;
    async function loadProductionData() {
      try {
        const response = await fetch("/api/admin/data", { credentials: "same-origin", cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(typeof result.error === "string" ? result.error : "Super Admin records could not be loaded.");
        }
        if (!active) return;
        setState((current) => ({
          ...current,
          mosques: Array.isArray(result.mosques) ? result.mosques : [],
          prayerSchedules: result.prayerSchedules && typeof result.prayerSchedules === "object" ? result.prayerSchedules : {},
          requests: Array.isArray(result.requests) ? result.requests : [],
          managers: Array.isArray(result.managers) ? result.managers : [],
          mosqueEvents: Array.isArray(result.mosqueEvents) ? result.mosqueEvents : [],
          globalEvents: Array.isArray(result.globalEvents) ? result.globalEvents : [],
          announcements: Array.isArray(result.announcements) ? result.announcements : [],
          notifications: Array.isArray(result.notifications) ? result.notifications : [],
          audit: Array.isArray(result.audit) ? result.audit : [],
          visitorProfiles: Array.isArray(result.visitorProfiles) ? result.visitorProfiles : [],
          settings: { ...current.settings, ...(result.settings ?? {}) },
        }));
        const errors = result.errors && typeof result.errors === "object"
          ? Object.fromEntries(Object.entries(result.errors).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
          : {};
        setDataErrors(errors);
        setDataConnected(Object.keys(errors).length === 0);
        const failed = Object.keys(errors);
        if (failed.length) notify(`Some records could not be loaded: ${failed.join(", ")}.`);
      } catch (error) {
        console.error("Unable to load Super Admin data", error);
        const message = error instanceof Error ? error.message : "Super Admin records could not be loaded.";
        if (active) {
          setDataConnected(false);
          setDataErrors({ connection: message });
          notify(message);
        }
      } finally {
        if (active) setRefreshing(false);
      }
    }
    setRefreshing(true);
    loadProductionData();
    return () => { active = false; };
  }, [refreshKey]);

  function notify(message: string) {
    setToast(message);
    setToastError(/could not|failed|not be|did not|denied|required|unavailable|invalid|no previous/i.test(message));
    setTimeout(() => setToast(""), 6000);
  }
  function audit(action: string, targetType: string, targetId: string, oldValues?: Record<string, unknown>, newValues?: Record<string, unknown>) {
    setState((current) => ({ ...current, audit: [{ id: crypto.randomUUID(), actorId: "super-admin", action, targetType, targetId, oldValues, newValues, createdAt: new Date().toISOString() }, ...current.audit] }));
  }
  async function call(name: string, payload: Record<string, unknown>) {
    // Core administration runs through verified same-origin Next.js routes so
    // publishing does not depend on Cloud Functions billing/deployment.
    const zimmedarAction = name === "reviewZimmedar"
      ? { action: "review", ...payload }
      : name === "setZimmedarAccountStatus"
        ? { action: "setStatus", ...payload }
        : name === "getReviewThread"
          ? { action: "getThread", ...payload }
          : name === "sendReviewMessage"
            ? { action: "message", ...payload }
            : null;
    if (zimmedarAction) {
      const response = await fetch("/api/admin/manager-actions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(zimmedarAction),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The administrator action failed.");
      return result;
    }

    const mosque = payload.mosque as Record<string, unknown> | undefined;
    const event = payload.event as Record<string, unknown> | undefined;
    const settings = payload.settings as Record<string, unknown> | undefined;
    const adminActions: Record<string, Record<string, unknown>> = {
      saveMosque: {
        action: "saveMosque",
        mosque: mosque && {
          id: mosque.id,
          name: mosque.name,
          address: mosque.address,
          locality: mosque.locality,
          city: mosque.city,
          state: mosque.state,
          postalCode: mosque.postalCode ?? null,
          phone: mosque.phone ?? null,
          latitude: mosque.latitude ?? null,
          longitude: mosque.longitude ?? null,
          googleMapsUrl: mosque.googleMapsUrl ?? null,
          verified: mosque.verified,
          active: mosque.active,
          imamName: mosque.imamName ?? null,
          mutawalliName: mosque.mutawalliName ?? null,
          maktabAvailable: mosque.maktabAvailable ?? false,
          maktabDetails: mosque.maktabDetails ?? null,
          janazahAvailable: mosque.janazahAvailable ?? false,
          charpaiAvailable: mosque.charpaiAvailable ?? false,
          charpaiCount: mosque.charpaiCount ?? null,
          facilities: mosque.facilities ?? [],
        },
      },
      deleteMosque: { action: "deleteMosque", mosqueId: payload.mosqueId },
      moderateMosqueEvent: { action: "moderateMosqueEvent", eventId: payload.eventId, status: payload.status },
      deleteMosqueEvent: { action: "deleteMosqueEvent", eventId: payload.eventId },
      saveGlobalEvent: {
        action: "saveGlobalEvent",
        event: event && {
          id: event.id,
          title: event.title,
          description: event.description,
          date: event.date,
          startTime: event.startTime,
          endTime: event.endTime,
          venue: event.venue,
          status: event.status,
        },
      },
      deleteGlobalEvent: { action: "deleteGlobalEvent", eventId: payload.eventId },
      adminCorrectPrayerTimes: { action: "adminCorrectPrayerTimes", mosqueId: payload.mosqueId, timings: payload.timings },
      restorePrayerTimes: { action: "restorePrayerTimes", mosqueId: payload.mosqueId },
      updateAdminSettings: {
        action: "updateAdminSettings",
        settings: settings && {
          reminderDays: settings.reminderDays,
          warningDays: settings.warningDays,
          inactiveDays: settings.inactiveDays,
          reliabilityWeights: settings.reliabilityWeights && (() => {
            const weights = settings.reliabilityWeights as Record<string, unknown>;
            return {
              verification: weights.verification,
              freshness: weights.freshness,
              activity: weights.activity,
              completeness: weights.completeness,
              events: weights.events,
            };
          })(),
          calculationMethod: settings.calculationMethod,
          asrMethod: settings.asrMethod,
          adsWeb: settings.adsWeb,
          testAds: settings.testAds,
          autoMaghrib: settings.autoMaghrib,
          autoMaghribJamaat: settings.autoMaghribJamaat,
          maghribAdjustmentMinutes: settings.maghribAdjustmentMinutes,
        },
      },
      updateAdSettings: { action: "updateAdSettings", adsWeb: payload.adsWeb, testAds: payload.testAds },
      saveAnnouncement: { action: "saveAnnouncement", announcement: payload.announcement },
      setAnnouncementStatus: { action: "setAnnouncementStatus", announcementId: payload.announcementId, status: payload.status },
      deleteAnnouncement: { action: "deleteAnnouncement", announcementId: payload.announcementId },
      sendAdminNotification: { action: "sendAdminNotification", ...payload },
    };
    const adminAction = adminActions[name];
    if (!adminAction) throw new Error(`${name} is not available on this deployment.`);
    const response = await fetch("/api/admin/publish", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(adminAction),
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 404) {
      throw new Error("The publishing service is not present on this deployment. Deploy the latest source and try again.");
    }
    if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The administrator action failed.");
    return result;
  }

  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    if (auth) await signOut(auth);
    router.push("/admin/login");
    router.refresh();
  }

  const visibleNav = nav.filter((item) => {
    if (item.superOnly) return Boolean(admin?.isSuperAdmin);
    if (!item.permissions?.length) return true;
    return item.permissions.some((permission) => canAdmin(admin?.permissions ?? [], permission, admin?.isSuperAdmin));
  });

  useEffect(() => {
    const item = nav.find((entry) => entry.id === tab);
    if (!item) return;
    const allowed = item.superOnly
      ? Boolean(admin?.isSuperAdmin)
      : !item.permissions?.length || item.permissions.some((permission) => canAdmin(admin?.permissions ?? [], permission, admin?.isSuperAdmin));
    if (!allowed) setTab("overview");
  }, [admin, tab]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const mosques = state.mosques.filter((m) => `${m.name} ${m.id} ${m.locality} ${m.address}`.toLowerCase().includes(q)).map((m) => ({ type: "Mosque", title: m.name, subtitle: `${m.id} · ${m.locality}`, tab: "mosques" as AdminTab }));
    const requests = state.requests.filter((r) => `${r.fullName} ${r.email ?? ""} ${r.mobilePrivate} ${r.mosqueName}`.toLowerCase().includes(q)).map((r) => ({ type: "Mosque Manager", title: r.fullName, subtitle: `${r.mosqueName} · ${r.email ?? r.mobilePrivate}`, tab: "zimmedars" as AdminTab }));
    return [...mosques, ...requests].slice(0, 8);
  }, [query, state.mosques, state.requests]);

  return <div className="min-h-screen bg-[#f4f6f3] text-ink dark:bg-[#071915] dark:text-white">
    <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[288px] max-w-[88vw] flex-col border-r bg-emerald-950 pb-[env(safe-area-inset-bottom)] text-white transition-transform lg:translate-x-0", menuOpen ? "translate-x-0" : "-translate-x-full")}>
      <div className="flex h-[70px] items-center justify-between border-b border-white/10 px-5 pt-[env(safe-area-inset-top)]"><div className="[&_span]:!text-white"><Logo /></div><button className="text-white/60 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={19} /></button></div>
      <div className="mx-4 mt-4 rounded-[18px] border border-champagne/20 bg-champagne/10 p-4"><div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.16em] text-champagne"><ShieldCheck size={13} />{admin ? adminRoleLabel(admin.role) : "Administrator"}</div><p className="mt-2 text-xs font-bold">{admin?.displayName ?? "Administrator"}</p><p className="mt-1 text-[12px] text-white/45">Restricted admin workspace</p></div>
      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-5" aria-label="Super Admin modules">{visibleNav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setMenuOpen(false); setQuery(""); }} className={cn("flex min-h-[48px] w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left text-[14px] font-semibold text-white/55 transition hover:bg-white/5 hover:text-white", tab === id && "bg-champagne text-emerald-950 hover:bg-champagne hover:text-emerald-950")}><Icon size={16} />{label}{id === "zimmedars" && state.requests.filter((r) => r.status === "pending").length > 0 && <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[9px]", tab === id ? "bg-emerald-950 text-white" : "bg-rose-500 text-white")}>{state.requests.filter((r) => r.status === "pending").length}</span>}</button>)}</nav>
      <div className="border-t border-white/10 p-4"><button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white/50 hover:bg-white/5 hover:text-white"><LogOut size={16} />Sign out securely</button></div>
    </aside>
    {menuOpen && <button className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
    <div className="lg:pl-[288px]"><header className="sticky top-0 z-30 flex min-h-[70px] items-center gap-3 border-b pt-[env(safe-area-inset-top)] bg-white/85 px-4 backdrop-blur-xl dark:bg-[#0b241e]/85 sm:px-6"><button className="icon-button lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={18} /></button><div className="relative max-w-xl flex-1"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} className="h-12 w-full rounded-[15px] border bg-emerald-950/[.025] pl-10 pr-4 text-[14px] outline-none focus:border-champagne dark:bg-white/5" placeholder="Search mosque, Mosque ID, manager, email or mobile…" />{query && <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"><X size={14} /></button>}{query && <div className="absolute left-0 right-0 top-14 z-50 mt-2 overflow-hidden rounded-[20px] border bg-white shadow-2xl dark:bg-emerald-950"><div className="border-b px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">Global search</div>{searchResults.length ? searchResults.map((result, index) => <button key={`${result.type}-${index}`} onClick={() => { setTab(result.tab); setQuery(""); }} className="flex w-full items-center gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-emerald-950/[.025] dark:hover:bg-white/5"><span className="rounded-lg bg-emerald-950/5 px-2 py-1 text-[11px] font-bold text-emerald-800 dark:bg-white/5 dark:text-champagne">{result.type}</span><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold">{result.title}</span><span className="mt-0.5 block truncate text-[12px] text-slate-400">{result.subtitle}</span></span><ChevronRight size={14} className="text-slate-300" /></button>) : <p className="p-5 text-center text-xs text-slate-400">No matching records.</p>}</div>}</div><div className="ml-auto flex items-center gap-3"><button onClick={() => setRefreshKey((value) => value + 1)} disabled={refreshing} className="icon-button" aria-label="Refresh admin records"><RefreshCw size={16} className={cn(refreshing && "animate-spin")} /></button><span className={cn("hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-bold sm:inline-flex", isFirebaseConfigured && dataConnected ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : "border-amber-500/20 bg-amber-50 text-amber-800")}><span className={cn("h-1.5 w-1.5 rounded-full", isFirebaseConfigured && dataConnected ? "bg-emerald-600" : "bg-amber-500")} />{!isFirebaseConfigured ? "Configuration required" : dataConnected ? "Firebase connected" : "Connection issue"}</span><div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-950 text-[13px] font-bold text-champagne dark:bg-champagne dark:text-emerald-950">{(admin?.displayName ?? "Admin").split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</div></div></header>
      <main className="p-4 pb-[calc(max(1.5rem,env(safe-area-inset-bottom))+72px)] sm:p-6 lg:p-8 lg:pb-8"><div className="mx-auto max-w-[1500px]">{Object.keys(dataErrors).length > 0 && <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-rose-500/25 bg-rose-50 p-4 text-xs leading-5 text-rose-950 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><CircleAlert size={17} className="mt-0.5 shrink-0" /><div><p><strong>Some Firebase records could not be loaded.</strong> {Object.entries(dataErrors).slice(0, 3).map(([key, message]) => `${key}: ${message}`).join(" · ")}</p><p className="mt-1">Open Firebase &amp; storage to see the exact connection issue and refresh public data.</p></div></div>{admin?.isSuperAdmin && <button onClick={() => setTab("firebase")} className="secondary-button shrink-0 !min-h-9 !px-3 !py-1.5 !text-[10px]"><Database size={13} />Open Firebase diagnostics</button>}</div>}{!isFirebaseConfigured && <div className="mb-6 flex gap-3 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><CircleAlert size={17} className="mt-0.5 shrink-0" /><p><strong>Firebase is not configured.</strong> Add the required public Firebase environment values and redeploy. Live records and privileged actions remain unavailable.</p></div>}{toast && <div className={cn("mb-6 flex items-center gap-2 rounded-2xl border p-4 text-xs font-semibold", toastError ? "border-rose-500/20 bg-rose-50 text-rose-900" : "border-emerald-600/20 bg-emerald-50 text-emerald-900")}>{toastError ? <CircleAlert size={16} /> : <BadgeCheck size={16} />}{toast}</div>}<AdminSection tab={tab} state={state} setState={setState} notify={notify} audit={audit} call={call} setTab={setTab} /></div></main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/90 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 shadow-[0_-12px_40px_rgba(6,45,34,.12)] backdrop-blur-2xl dark:bg-[#0b241e]/90 lg:hidden" aria-label="Admin quick navigation">
        <div className="mx-auto flex max-w-lg gap-1">
          {([
            { id: "overview", label: "Overview", icon: LayoutDashboard },
            { id: "mosques", label: "Mosques", icon: Building2 },
            { id: "zimmedars", label: "Requests", icon: UserCog },
            { id: "prayers", label: "Prayers", icon: MonitorCheck },
          ] as const).filter((item) => visibleNav.some((navItem) => navItem.id === item.id)).map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setQuery(""); }} className={cn("relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[17px] px-1 text-[10px] font-semibold text-slate-400 transition active:scale-95", tab === id && "bg-emerald-950/[.055] text-emerald-900 dark:bg-white/[.07] dark:text-champagne")}><Icon size={19} strokeWidth={tab === id ? 2.4 : 1.8} /><span>{label}</span>{id === "zimmedars" && state.requests.some((request) => request.status === "pending") && <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-rose-500" />}</button>)}
          <button onClick={() => setMenuOpen(true)} className="flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[17px] px-1 text-[10px] font-semibold text-slate-400 active:scale-95"><Menu size={19} /><span>More</span></button>
        </div>
      </nav>
    </div>
  </div>;
}
