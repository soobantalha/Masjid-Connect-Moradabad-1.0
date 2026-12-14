"use client";

import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import {
  Archive, ArrowLeft, BadgeCheck, Bell, Building2, CalendarDays, Check,
  CheckCircle2, ChevronRight, CircleAlert, Clock3, ExternalLink, FileClock,
  Globe2, LayoutDashboard, LoaderCircle, LogOut, MapPin, Megaphone, Menu,
  Phone, Plus, Save, Settings, ShieldCheck, Sparkles, X,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { PrayerTimesPanel } from "@/components/prayer";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { clearZimmedarSession } from "@/lib/auth-client";
import { calculateMoradabadPrayers, displayClock, PRAYER_ORDER } from "@/lib/prayer";
import { PRAYER_LABELS, type Announcement, type DailyPrayers, type Mosque, type MosqueEvent, type PrayerName } from "@/lib/types";
import { useZimmedar } from "./context";
import { cn } from "@/lib/utils";
import { LocationAssistant } from "@/components/location-assistant";
import { isGoogleMapsLink, isValidCoordinates } from "@/lib/location";

type Tab = "overview" | "mosque" | "timings" | "events" | "announcements" | "history" | "account";
const nav: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "mosque", label: "Mosque profile", icon: Building2 },
  { id: "timings", label: "Prayer timings", icon: Clock3 },
  { id: "events", label: "Mosque events", icon: CalendarDays },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "history", label: "Update history", icon: FileClock },
  { id: "account", label: "Account & status", icon: Settings },
];

interface UpdateLog { id: string; type: string; summary: string; createdAt: string; actor: string }

export default function ZimmedarDashboard() {
  const profile = useZimmedar();
  const router = useRouter();
  const [mosque, setMosque] = useState<Mosque | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [timings, setTimings] = useState<DailyPrayers>(() => calculateMoradabadPrayers());
  const [events, setEvents] = useState<MosqueEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [logs, setLogs] = useState<UpdateLog[]>([]);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [loadingContent, setLoadingContent] = useState(true);
  const displayName = profile?.displayName ?? "Mosque Manager";
  const mosqueName = mosque?.name ?? "Assigned mosque";

  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 6000); return () => clearTimeout(timer); }, [notice]);
  function notify(message: string, error = false) { setNoticeError(error); setNotice(message); }

  async function loadContent() {
    setLoadingContent(true);
    try {
      const response = await fetch("/api/manager/content", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) { router.replace("/manager/login"); return; }
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Your mosque records could not be loaded.");
      setMosque(result.mosque);
      setTimings(result.timings ?? calculateMoradabadPrayers());
      setEvents(result.events ?? []);
      setAnnouncements(result.announcements ?? []);
      setLogs(result.logs ?? []);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Your mosque records could not be loaded.", true);
    } finally {
      setLoadingContent(false);
    }
  }

  useEffect(() => {
    if (profile?.mosqueId) void loadContent();
    else setLoadingContent(false);
    // The server derives the mosque from the verified session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.mosqueId]);

  async function logout() { await clearZimmedarSession(); if (auth) await signOut(auth); router.push("/manager/login"); router.refresh(); }
  function addLog(type: string, summary: string) {
    setLogs((current) => [{ id: crypto.randomUUID(), type, summary, createdAt: new Date().toISOString(), actor: displayName }, ...current]);
  }

  return <div className="min-h-screen bg-[#f4f6f3] dark:bg-[#071915]">
    <header className="sticky top-0 z-40 border-b bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:bg-emerald-950/80">
      <div className="flex min-h-[68px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button className="icon-button lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open portal navigation"><Menu size={18} /></button>
          <Logo />
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-700/15 bg-emerald-50 px-3 py-1.5 text-[12px] font-bold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200 sm:inline-flex"><BadgeCheck size={12} />Verified account</span>
          <div className="hidden text-right sm:block"><p className="text-xs font-bold">{displayName}</p><p className="max-w-[220px] truncate text-[12px] text-slate-400">{mosqueName}</p></div>
          <button onClick={logout} className="icon-button" aria-label="Sign out"><LogOut size={16} /></button>
        </div>
      </div>
    </header>
    <div className="flex">
      <aside className={cn("fixed inset-y-0 left-0 z-50 w-[288px] max-w-[88vw] border-r bg-white p-4 pb-[env(safe-area-inset-bottom)] transition-transform dark:bg-[#0b241e] lg:sticky lg:top-[calc(68px+env(safe-area-inset-top))] lg:z-10 lg:h-[calc(100vh-68px-env(safe-area-inset-top))] lg:translate-x-0", menuOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="mb-5 flex items-center justify-between px-2 lg:hidden"><Logo /><button className="icon-button" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={17} /></button></div>
        <div className="rounded-[20px] bg-emerald-950 p-5 text-white dark:bg-champagne dark:text-emerald-950">
          <p className="text-[11px] font-bold uppercase tracking-[.16em] text-champagne dark:text-emerald-950/60">Assigned mosque</p>
          <p className="mt-2 font-display font-bold">{mosqueName}</p>
          <p className="mt-1 text-[10px] text-white/50 dark:text-emerald-950/60">{mosque?.locality ?? "Verified assignment"} · ID {(profile?.mosqueId ?? "").toUpperCase()}</p>
        </div>
        <nav className="mt-5 space-y-1" aria-label="Mosque Manager portal">
          {nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setMenuOpen(false); }} className={cn("flex min-h-[50px] w-full items-center gap-3 rounded-[15px] px-4 py-3 text-left text-[15px] font-semibold text-slate-500 transition hover:bg-emerald-950/5 hover:text-emerald-950 dark:hover:bg-white/5 dark:hover:text-white", tab === id && "bg-emerald-950 text-white hover:bg-emerald-950 hover:text-white dark:bg-champagne dark:text-emerald-950 dark:hover:bg-champagne dark:hover:text-emerald-950")}><Icon size={17} />{label}</button>)}
        </nav>
        <div className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 right-4 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><div className="flex gap-2"><ShieldCheck size={15} className="shrink-0 text-emerald-700 dark:text-champagne" /><p className="text-[10px] leading-4 text-slate-500">Only your assigned mosque is accessible. Privileged updates are validated on the server.</p></div></div>
      </aside>
      {menuOpen && <button className="fixed inset-0 z-40 bg-emerald-950/40 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <main className="min-w-0 flex-1 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 lg:p-8"><div className="mx-auto max-w-6xl">
        {!isFirebaseConfigured && <div className="mb-6 flex gap-3 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"><CircleAlert size={17} className="mt-0.5 shrink-0" /><p><strong>Firebase is not configured.</strong> Add the required environment values and redeploy before publishing.</p></div>}
        {notice && <div className={cn("mb-6 flex items-center gap-2 rounded-2xl border p-4 text-sm font-semibold", noticeError ? "border-rose-500/20 bg-rose-50 text-rose-900 dark:bg-rose-400/10 dark:text-rose-100" : "border-emerald-600/20 bg-emerald-50 text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-100")}>{noticeError ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{notice}</div>}
        {loadingContent ? <div className="flex min-h-[50vh] items-center justify-center"><LoaderCircle className="animate-spin text-emerald-800" /></div> : <>
          {tab === "overview" && <Overview timings={timings} events={events} logs={logs} setTab={setTab} mosqueName={mosqueName} displayName={displayName} />}
          {tab === "mosque" && mosque && <MosqueProfileEditor mosque={mosque} onSaved={(updated) => { setMosque(updated); addLog("Mosque profile", "Public mosque details updated"); notify("Mosque profile saved and published."); }} />}
          {tab === "timings" && <TimingEditor timings={timings} onSave={(next) => { setTimings(next); addLog("Prayer timings", "Azaan and Jamaat schedule updated"); notify("Prayer timings published successfully."); void loadContent(); }} />}
          {tab === "events" && <EventManager events={events} mosqueName={mosqueName} onCreate={(event) => { setEvents((current) => [event, ...current]); addLog("Mosque event", event.title); notify("Mosque event published on your mosque page and the events calendar."); }} onStatus={(id, status) => setEvents((current) => current.map((event) => event.id === id ? { ...event, status } : event))} />}
          {tab === "announcements" && <AnnouncementManager announcements={announcements} onCreate={(announcement) => { setAnnouncements((current) => [announcement, ...current]); addLog("Announcement", announcement.title); notify("Announcement published on your mosque page."); }} onStatus={(id, status) => setAnnouncements((current) => current.map((item) => item.id === id ? { ...item, status } : item))} />}
          {tab === "history" && <History logs={logs} />}
          {tab === "account" && <AccountStatus displayName={displayName} mosqueName={mosqueName} mosqueId={profile?.mosqueId ?? ""} />}
        </>}
      </div></main>
    </div>
  </div>;
}

function Overview({ timings, events, logs, setTab, mosqueName, displayName }: { timings: DailyPrayers; events: MosqueEvent[]; logs: UpdateLog[]; setTab: (tab: Tab) => void; mosqueName: string; displayName: string }) {
  return <><PageHeader eyebrow="Mosque Manager portal" title={`Assalamu alaikum, ${displayName}`} description={`Manage verified public information for ${mosqueName}.`} action={<button className="primary-button" onClick={() => setTab("timings")}>Update prayer times</button>} />
    <div className="grid gap-4 sm:grid-cols-3"><StatCard icon={Clock3} label="Today’s Fajr Jamaat" value={displayClock(timings.fajr.jamaat)} /><StatCard icon={CalendarDays} label="Mosque events" value={String(events.length)} /><StatCard icon={ShieldCheck} label="Account status" value="Verified" /></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]"><PrayerTimesPanel timings={timings} source="mosque-verified" mosqueName={mosqueName} /><div className="space-y-5"><div className="solid-card rounded-[26px] p-5"><h3 className="font-display font-bold">Quick actions</h3><div className="mt-4 space-y-2"><QuickButton icon={Building2} label="Edit mosque profile" onClick={() => setTab("mosque")} /><QuickButton icon={Clock3} label="Update Azaan & Jamaat" onClick={() => setTab("timings")} /><QuickButton icon={CalendarDays} label="Add mosque event" onClick={() => setTab("events")} /><QuickButton icon={Megaphone} label="Publish announcement" onClick={() => setTab("announcements")} /><QuickButton icon={Sparkles} label="View user & manager demo" onClick={() => { window.location.href = "/home#demo"; }} /><QuickButton icon={Settings} label="Account & verification status" onClick={() => setTab("account")} /></div></div><div className="solid-card rounded-[26px] p-5"><div className="flex items-center gap-2"><Sparkles size={16} className="text-champagne-dark" /><h3 className="font-display font-bold">Recent activity</h3></div><div className="mt-4 space-y-4">{logs.slice(0, 3).map((log) => <div key={log.id} className="border-l-2 border-champagne pl-3"><p className="text-xs font-bold">{log.type}</p><p className="mt-1 text-[11px] text-slate-500">{log.summary}</p><p className="mt-1 text-[9px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(log.createdAt))}</p></div>)}{!logs.length && <p className="text-xs text-slate-400">Published updates will appear here.</p>}</div></div></div></div>
  </>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">{eyebrow}</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-.04em]">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p></div>{action}</div>;
}
function StatCard({ icon: Icon, label, value }: { icon: typeof Clock3; label: string; value: string }) { return <div className="solid-card rounded-[24px] p-5"><div className="flex items-center justify-between"><p className="text-xs font-medium text-slate-500">{label}</p><Icon size={17} className="text-champagne-dark" /></div><p className="mt-4 font-display text-2xl font-bold tracking-tight">{value}</p></div>; }
function QuickButton({ icon: Icon, label, onClick }: { icon: typeof Clock3; label: string; onClick: () => void }) { return <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border bg-white/50 p-3.5 text-left text-xs font-bold transition hover:border-champagne dark:bg-white/[.025]"><Icon size={16} className="text-emerald-700 dark:text-champagne" />{label}<ChevronRight size={14} className="ml-auto text-slate-400" /></button>; }

function MosqueProfileEditor({ mosque, onSaved }: { mosque: Mosque; onSaved: (mosque: Mosque, sheetsSynced: boolean) => void }) {
  const [form, setForm] = useState({
    name: mosque.name,
    address: mosque.address,
    locality: mosque.locality,
    city: mosque.city,
    state: mosque.state,
    postalCode: mosque.postalCode ?? "",
    phone: mosque.phone ?? "",
    publicContactName: mosque.publicContactName ?? "",
    publicContactPhone: mosque.publicContactPhone ?? "",
    latitude: mosque.latitude?.toString() ?? "",
    longitude: mosque.longitude?.toString() ?? "",
    googleMapsUrl: mosque.googleMapsUrl ?? "",
    imamName: mosque.imamName ?? "",
    mutawalliName: mosque.mutawalliName ?? "",
    maktabAvailable: mosque.maktabAvailable === true,
    maktabDetails: mosque.maktabDetails ?? "",
    janazahAvailable: mosque.janazahAvailable === true,
    charpaiAvailable: mosque.charpaiAvailable === true,
    charpaiCount: mosque.charpaiCount?.toString() ?? "",
    facilities: (mosque.facilities ?? []).join(", "),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  function update(key: keyof typeof form, value: string | boolean) { setForm((current) => ({ ...current, [key]: value })); setSaved(""); }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved("");
    setBusy(true);
    try {
      const latitude = form.latitude.trim() ? Number(form.latitude) : null;
      const longitude = form.longitude.trim() ? Number(form.longitude) : null;
      if (form.googleMapsUrl.trim() && !isGoogleMapsLink(form.googleMapsUrl)) throw new Error("Use a valid HTTPS Google Maps share link.");
      if ((latitude === null) !== (longitude === null)) throw new Error("Enter both latitude and longitude, or leave both empty.");
      if (latitude !== null && longitude !== null && !isValidCoordinates(latitude, longitude)) throw new Error("Enter valid mosque coordinates.");
      const response = await fetch("/api/manager/mosque", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          address: form.address,
          locality: form.locality,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode.trim() || null,
          phone: form.phone.trim() || null,
          publicContactName: form.publicContactName.trim() || null,
          publicContactPhone: form.publicContactPhone.trim() || null,
          latitude,
          longitude,
          googleMapsUrl: form.googleMapsUrl.trim() || null,
          imamName: form.imamName.trim() || null,
          mutawalliName: form.mutawalliName.trim() || null,
          maktabAvailable: form.maktabAvailable,
          maktabDetails: form.maktabDetails.trim() || null,
          janazahAvailable: form.janazahAvailable,
          charpaiAvailable: form.charpaiAvailable,
          charpaiCount: form.charpaiAvailable && form.charpaiCount.trim() ? Number(form.charpaiCount) : null,
          facilities: form.facilities.split(",").map((item) => item.trim()).filter(Boolean),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The mosque profile could not be saved.");
      const sheetsSynced = result.sheetsSynced === true;
      onSaved(result.mosque, sheetsSynced);
      setSaved("Changes saved and published.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The mosque profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return <> <PageHeader eyebrow="Public identity" title="Mosque profile" description="Keep your assigned mosque’s public details accurate. Verification, active status, ownership and the mosque ID remain controlled by the Super Admin." />
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="solid-card rounded-[28px] p-6 sm:p-7">
        <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-950 text-champagne"><Building2 size={20} /></span><div><h2 className="font-display text-lg font-bold">Mosque details</h2><p className="mt-0.5 text-[11px] text-slate-400">Public directory details, one public contact and private operational contact</p></div></div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Input label="Mosque name" value={form.name} onChange={(value) => update("name", value)} required />
          <Input label="Locality" value={form.locality} onChange={(value) => update("locality", value)} required />
          <label className="sm:col-span-2"><span className="label">Full postal address</span><textarea className="field min-h-24" value={form.address} onChange={(e) => update("address", e.target.value)} required minLength={8} /></label>
          <Input label="City" value={form.city} onChange={(value) => update("city", value)} required />
          <Input label="State" value={form.state} onChange={(value) => update("state", value)} required />
          <Input label="Postal code" value={form.postalCode} onChange={(value) => update("postalCode", value)} />
          <Input label="Official phone (private)" value={form.phone} onChange={(value) => update("phone", value)} type="tel" />
          <div className="sm:col-span-2 rounded-2xl border border-champagne/35 bg-champagne/[.07] p-4">
            <p className="text-xs font-bold">Official public contact</p>
            <p className="mt-1 text-[11px] leading-5 text-slate-500">Add one public contact person — for example the Imam, Muazzin or mosque office — so visitors and people outside Moradabad can contact the mosque. Do not enter a private personal number.</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <Input label="Official contact person (Imam / Muazzin / office)" value={form.publicContactName} onChange={(value) => update("publicContactName", value)} />
              <Input label="Public contact number (shown to users)" value={form.publicContactPhone} onChange={(value) => update("publicContactPhone", value)} type="tel" />
            </div>
          </div>
          <div className="sm:col-span-2"><LocationAssistant idPrefix="manager-mosque" value={{ googleMapsUrl: form.googleMapsUrl, latitude: form.latitude, longitude: form.longitude }} onChange={(location) => { setForm((current) => ({ ...current, ...location })); setSaved(""); }} /></div>
          <label className="sm:col-span-2"><span className="label">Facilities (comma separated)</span><input className="field" value={form.facilities} onChange={(e) => update("facilities", e.target.value)} placeholder="Wudu area, Women’s prayer area, Parking" /><span className="mt-1.5 block text-[12px] text-slate-400">Up to 30 facilities. These appear as public tags on your mosque page.</span></label>
          <Input label="Imam name (optional)" value={form.imamName} onChange={(value) => update("imamName", value)} />
          <Input label="Mutawalli name (optional)" value={form.mutawalliName} onChange={(value) => update("mutawalliName", value)} />
          <div className="sm:col-span-2 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]">
            <p className="text-xs font-bold">Community services</p>
            <p className="mt-1 text-[10px] leading-4 text-slate-400">Mark only services that are actually available. Leave optional details blank where they do not apply.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.maktabAvailable} onChange={(e) => update("maktabAvailable", e.target.checked)} className="h-4 w-4 accent-emerald-800" />Maktab available</label>
              <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.janazahAvailable} onChange={(e) => update("janazahAvailable", e.target.checked)} className="h-4 w-4 accent-emerald-800" />Janazah facility available</label>
              <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.charpaiAvailable} onChange={(e) => update("charpaiAvailable", e.target.checked)} className="h-4 w-4 accent-emerald-800" />Charpai available</label>
              {form.charpaiAvailable && <Input label="Number of charpais" type="number" value={form.charpaiCount} onChange={(value) => update("charpaiCount", value)} />}
              {form.maktabAvailable && <label className="sm:col-span-2"><span className="label">Maktab details (optional)</span><input className="field" value={form.maktabDetails} onChange={(e) => update("maktabDetails", e.target.value)} placeholder="Timings, age group or contact" maxLength={300} /></label>}
            </div>
          </div>
        </div>
        {error && <p className="mt-5 rounded-2xl border border-rose-500/20 bg-rose-50 p-4 text-xs leading-5 text-rose-800">{error}</p>}
        {saved && <p className="mt-5 flex gap-2 rounded-2xl border border-emerald-600/20 bg-emerald-50 p-4 text-xs leading-5 text-emerald-900"><CheckCircle2 size={16} className="mt-0.5 shrink-0" />{saved}</p>}
        <div className="mt-6 flex justify-end"><button disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}Save & publish profile</button></div>
      </div>
      <aside className="space-y-5">
        <div className="solid-card rounded-[26px] p-6"><p className="eyebrow">Current public record</p><h2 className="mt-2 font-display text-xl font-bold">{mosque.name}</h2><p className="mt-3 flex gap-2 text-xs leading-5 text-slate-500"><MapPin size={14} className="mt-0.5 shrink-0 text-champagne-dark" />{mosque.address}, {mosque.locality}, {mosque.city}, {mosque.state} {mosque.postalCode}</p>{mosque.phone && <p className="mt-3 flex items-center gap-2 text-xs text-slate-500"><Phone size={13} />Private: {mosque.phone}</p>}
          {mosque.publicContactPhone && <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-champagne"><Phone size={13} />{mosque.publicContactName || "Public contact"}: {mosque.publicContactPhone}</p>}<div className="mt-4 flex flex-wrap gap-2">{mosque.facilities?.map((facility) => <span key={facility} className="pill">{facility}</span>)}</div></div>
        <div className="rounded-[26px] bg-emerald-950 p-6 text-white"><ShieldCheck size={20} className="text-champagne" /><h3 className="mt-3 font-display font-bold">Server-enforced isolation</h3><p className="mt-2 text-xs leading-6 text-white/55">The server uses your verified session’s mosque ID. It ignores any mosque ID sent by the browser, so another mosque’s profile cannot be edited.</p></div>
        <div className="solid-card rounded-[26px] p-6"><Globe2 size={18} className="text-champagne-dark" /><h3 className="mt-3 font-display font-bold">Publication</h3><p className="mt-2 text-xs leading-6 text-slate-500">Saved details become visible on public surfaces after their short cache refresh. A private audit entry records old and new values.</p></div>
      </aside>
    </form>
  </>;
}

function TimingEditor({ timings, onSave }: { timings: DailyPrayers; onSave: (timings: DailyPrayers, sheetsSynced: boolean) => void }) {
  const [draft, setDraft] = useState<DailyPrayers>(timings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(timings);
  function update(name: PrayerName, field: "azaan" | "jamaat", value: string) { setDraft((current) => ({ ...current, [name]: { ...current[name], [field]: value || undefined } })); }
  async function publish() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/manager/prayer-times", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timings: draft }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Publishing failed. No changes were saved.");
      onSave(draft, result.sheetsSynced === true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Publishing failed. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }
  return <><PageHeader eyebrow="Daily schedule" title="Azaan & Jamaat timings" description="Set congregation times separately from Azaan. Every published update stores old values, new values, actor and timestamp." action={<button disabled={!dirty || busy} onClick={publish} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}Publish verified timings</button>} />
    <div className="solid-card overflow-hidden rounded-[28px]"><div className="hidden grid-cols-[1fr_1fr_1fr] gap-4 border-b bg-emerald-950/[.025] px-6 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400 dark:bg-white/[.025] sm:grid"><span>Prayer</span><span>Azaan time</span><span>Jamaat time</span></div><div className="divide-y">{PRAYER_ORDER.map((name) => <div key={name} className="grid gap-3 p-5 sm:grid-cols-[1fr_1fr_1fr] sm:items-center sm:gap-4 sm:px-6"><div><p className="text-sm font-bold">{PRAYER_LABELS[name].en}</p><p className="mt-0.5 font-serif text-[11px] text-slate-400">{PRAYER_LABELS[name].arabic}</p></div><label><span className="label sm:hidden">Azaan</span><input type="time" value={draft[name].azaan} onChange={(e) => update(name, "azaan", e.target.value)} className="field" required /></label><label><span className="label sm:hidden">Jamaat</span><input type="time" value={draft[name].jamaat ?? ""} onChange={(e) => update(name, "jamaat", e.target.value)} disabled={name === "sunrise"} className="field disabled:opacity-40" placeholder="Not applicable" /></label></div>)}</div></div>
    <div className="mt-5 flex gap-3 rounded-2xl border border-champagne/30 bg-champagne/10 p-4 text-xs leading-5 text-slate-600 dark:text-slate-300"><CircleAlert size={16} className="mt-0.5 shrink-0 text-champagne-dark" /><p>Sunrise is displayed for information and has no Jamaat. Your mosque remains responsible for checking every time before publication. Calculated city estimates are never presented as your verified congregation schedule. Maghrib Azaan advances automatically for Moradabad each day; other values remain unchanged until an authorised update.</p></div>{error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
  </>;
}

function EventManager({ events, mosqueName, onCreate, onStatus }: { events: MosqueEvent[]; mosqueName: string; onCreate: (event: MosqueEvent) => void; onStatus: (id: string, status: "published" | "archived") => void }) {
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ title: "", description: "", date: "", startTime: "", endTime: "", venue: mosqueName });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/manager/events", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The event could not be published.");
      onCreate(result.event);
      setForm({ title: "", description: "", date: "", startTime: "", endTime: "", venue: mosqueName });
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The event could not be published.");
    } finally {
      setBusy(false);
    }
  }
  async function setStatus(id: string, status: "published" | "archived") {
    setError("");
    setStatusBusy(id);
    try {
      const response = await fetch("/api/manager/events", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The event status could not be changed.");
      onStatus(id, status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The event status could not be changed.");
    } finally {
      setStatusBusy("");
    }
  }
  return <><PageHeader eyebrow="Mosque only" title="Events at your mosque" description="These events belong only to your assigned mosque and appear on its page and the public events calendar. City-wide events are managed separately by the Super Admin." action={<button className="primary-button" onClick={() => setShowForm((v) => !v)}>{showForm ? <X size={16} /> : <Plus size={16} />}{showForm ? "Close" : "Add mosque event"}</button>} />
    {showForm && <form onSubmit={submit} className="solid-card mb-6 rounded-[28px] p-6"><h3 className="font-display text-lg font-bold">New mosque event</h3><div className="mt-5 grid gap-5 sm:grid-cols-2"><Input label="Event title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required /><Input label="Venue" value={form.venue} onChange={(v) => setForm({ ...form, venue: v })} required /><Input label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} required /><div className="grid grid-cols-2 gap-3"><Input label="Start time" type="time" value={form.startTime} onChange={(v) => setForm({ ...form, startTime: v })} required /><Input label="End time" type="time" value={form.endTime} onChange={(v) => setForm({ ...form, endTime: v })} /></div><label className="sm:col-span-2"><span className="label">Description</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="field min-h-28" required /></label></div>{error && <p className="mt-4 text-sm text-rose-600">{error}</p>}<div className="mt-5 flex justify-end"><button disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}Publish event</button></div></form>}
    <div className="grid gap-4 md:grid-cols-2">{events.map((event) => <article key={event.id} className="solid-card rounded-[24px] p-5"><div className="flex items-center justify-between"><span className={cn("pill", event.status === "archived" && "opacity-60")}>{event.status}</span><span className="text-xs text-slate-400">{event.date}</span></div><h3 className="mt-4 font-display text-lg font-bold">{event.title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{event.description}</p><p className="mt-4 text-xs text-slate-500">{event.startTime}{event.endTime ? `–${event.endTime}` : ""} · {event.venue}</p><div className="mt-4 flex justify-end"><button disabled={statusBusy === event.id} onClick={() => void setStatus(event.id, event.status === "published" ? "archived" : "published")} className="secondary-button !min-h-8 !px-3 !py-1 !text-[10px] disabled:opacity-50">{statusBusy === event.id ? <LoaderCircle size={12} className="animate-spin" /> : event.status === "published" ? <><Archive size={12} />Archive</> : <><Check size={12} />Publish again</>}</button></div></article>)}</div>
    {!events.length && <div className="solid-card rounded-[26px] p-8 text-center text-sm text-slate-500">No mosque events yet. Publish the first event using the button above.</div>}
  </>;
}

function AnnouncementManager({ announcements, onCreate, onStatus }: { announcements: Announcement[]; onCreate: (announcement: Announcement) => void; onStatus: (id: string, status: "published" | "archived") => void }) {
  const [form, setForm] = useState({ title: "", body: "", priority: "normal" as "normal" | "important" | "emergency" });
  const [busy, setBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState("");
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/manager/announcements", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The announcement could not be published.");
      onCreate(result.announcement);
      setForm({ title: "", body: "", priority: "normal" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The announcement could not be published.");
    } finally {
      setBusy(false);
    }
  }
  async function setStatus(id: string, status: "published" | "archived") {
    setError("");
    setStatusBusy(id);
    try {
      const response = await fetch("/api/manager/announcements", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The announcement status could not be changed.");
      onStatus(id, status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The announcement status could not be changed.");
    } finally {
      setStatusBusy("");
    }
  }
  return <><PageHeader eyebrow="Community updates" title="Mosque announcements" description="Keep announcements clear and relevant. Emergency notifications should be reserved for genuinely urgent community information." />
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]"><form onSubmit={submit} className="solid-card h-fit rounded-[26px] p-6"><h3 className="font-display font-bold">New announcement</h3><div className="mt-5 space-y-4"><Input label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required /><label><span className="label">Priority</span><select className="field" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as typeof form.priority })}><option value="normal">Normal</option><option value="important">Important</option><option value="emergency">Emergency</option></select></label><label><span className="label">Message</span><textarea className="field min-h-32" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required maxLength={600} /></label><p className="text-right text-[12px] text-slate-400">{form.body.length}/600</p>{error && <p className="text-sm text-rose-600">{error}</p>}<button disabled={busy} className="primary-button w-full">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Megaphone size={16} />}Publish announcement</button></div></form><div className="space-y-4">{announcements.map((item) => <article key={item.id} className="solid-card rounded-[24px] p-5"><div className="flex items-center justify-between"><span className={cn("pill", item.priority === "emergency" && "border-rose-400/30 text-rose-600", item.priority === "important" && "border-champagne/40 text-champagne-dark", item.status === "archived" && "opacity-60")}>{item.priority} · {item.status ?? "published"}</span><time className="text-[12px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(item.publishedAt))}</time></div><h3 className="mt-3 font-display font-bold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{item.body}</p><div className="mt-4 flex justify-end"><button disabled={statusBusy === item.id} onClick={() => void setStatus(item.id, item.status === "archived" ? "published" : "archived")} className="secondary-button !min-h-8 !px-3 !py-1 !text-[10px] disabled:opacity-50">{statusBusy === item.id ? <LoaderCircle size={12} className="animate-spin" /> : item.status === "archived" ? <><Check size={12} />Publish again</> : <><Archive size={12} />Archive</>}</button></div></article>)}{!announcements.length && <div className="solid-card rounded-[26px] p-8 text-center text-sm text-slate-500">No announcements yet. Publish the first update using the form.</div>}</div></div>
  </>;
}

function History({ logs }: { logs: UpdateLog[] }) { return <><PageHeader eyebrow="Accountability" title="Update history" description="Your recent verified publishing activity. Production audit records are append-only and include old/new values, actor and server timestamp." /><div className="solid-card overflow-hidden rounded-[26px]"><div className="overflow-x-auto"><table className="w-full min-w-[650px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]"><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">Type</th><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">Change</th><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">By</th><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">Timestamp</th></tr></thead><tbody>{logs.map((log) => <tr key={log.id}><td className="table-cell font-bold">{log.type}</td><td className="table-cell text-slate-500">{log.summary}</td><td className="table-cell text-slate-500">{log.actor}</td><td className="table-cell text-xs text-slate-500">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(log.createdAt))}</td></tr>)}</tbody></table></div></div></>; }
function AccountStatus({ displayName, mosqueName, mosqueId }: { displayName: string; mosqueName: string; mosqueId: string }) { return <><PageHeader eyebrow="Permissions" title="Account & verification" description="Your access is limited to one assigned mosque and remains subject to annual re-verification." /><div className="grid gap-5 md:grid-cols-2"><div className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800"><BadgeCheck size={20} /></span><div><p className="font-display font-bold">Verified Mosque Manager</p><p className="text-xs text-slate-500">Active account</p></div></div><dl className="mt-6 space-y-4 text-sm"><InfoRow label="Name" value={displayName} /><InfoRow label="Assigned mosque" value={mosqueName} /><InfoRow label="Mosque ID" value={mosqueId} /><InfoRow label="Role" value="Mosque Manager" /><InfoRow label="Annual re-verification" value="Required" /></dl></div><div className="solid-card rounded-[26px] p-6"><ShieldCheck size={23} className="text-champagne-dark" /><h3 className="mt-4 font-display text-lg font-bold">Account security</h3><p className="mt-2 text-sm leading-6 text-slate-500">Sign-in uses your verified email/password or Google account. Never share your password or verification links. Contact the Super Admin to recover access, change your registered email or mobile number, or transfer responsibility to another committee representative.</p><div className="mt-5 rounded-2xl border bg-emerald-950/[.025] p-4 text-xs leading-5 text-slate-500 dark:bg-white/[.025]">Suspension, revocation and responsibility transfer are recorded in the private security audit trail.</div></div></div></>; }
function InfoRow({ label, value }: { label: string; value: string }) { return <div className="flex justify-between gap-4 border-b pb-3"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>; }
function Input({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) { return <label><span className="label">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="field" required={required} /></label>; }
