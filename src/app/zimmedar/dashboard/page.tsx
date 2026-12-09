"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BadgeCheck, Bell, CalendarDays, Check, CheckCircle2, ChevronRight,
  CircleAlert, Clock3, FileClock, LayoutDashboard, LoaderCircle, LogOut, Megaphone,
  Menu, Plus, Save, Settings, ShieldCheck, Sparkles, X,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { PrayerTimesPanel } from "@/components/prayer";
import { auth, db, functions, isFirebaseConfigured } from "@/lib/firebase";
import { clearZimmedarSession } from "@/lib/auth-client";
import { DEMO_ANNOUNCEMENTS, DEMO_MOSQUE_EVENTS, DEMO_MOSQUES, getDemoSchedule } from "@/lib/data";
import { calculateMoradabadPrayers, dateKeyInMoradabad, displayClock, PRAYER_ORDER } from "@/lib/prayer";
import { PRAYER_LABELS, type DailyPrayers, type MosqueEvent, type PrayerName } from "@/lib/types";
import { useZimmedar } from "./context";
import { cn } from "@/lib/utils";

type Tab = "overview" | "timings" | "events" | "announcements" | "history" | "account";
const nav: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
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
  const [mosque, setMosque] = useState(DEMO_MOSQUES[0]);
  const initialSchedule = getDemoSchedule(mosque.id)!;
  const [tab, setTab] = useState<Tab>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [timings, setTimings] = useState<DailyPrayers>(initialSchedule.timings);
  const [events, setEvents] = useState<MosqueEvent[]>(DEMO_MOSQUE_EVENTS);
  const [announcements, setAnnouncements] = useState(DEMO_ANNOUNCEMENTS);
  const [logs, setLogs] = useState<UpdateLog[]>([{ id: "initial", type: "Prayer timings", summary: "Current published schedule loaded", createdAt: initialSchedule.updatedAt ?? new Date().toISOString(), actor: profile?.displayName ?? "Preview Zimmedar" }]);
  const [notice, setNotice] = useState("");
  const displayName = profile?.displayName ?? "Preview Zimmedar";

  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 5000); return () => clearTimeout(timer); }, [notice]);

  useEffect(() => {
    if (!isFirebaseConfigured || !db || !profile?.mosqueId) return;
    let active = true;
    async function loadAssignedMosque() {
      try {
        const [mosqueSnap, scheduleSnap, eventSnap, announcementSnap, logSnap] = await Promise.all([
          getDoc(doc(db!, "mosques", profile!.mosqueId)),
          getDoc(doc(db!, "prayer_times", `${profile!.mosqueId}_${dateKeyInMoradabad()}`)),
          getDocs(query(collection(db!, "mosque_events"), where("mosqueId", "==", profile!.mosqueId), orderBy("date", "desc"), limit(100))),
          getDocs(query(collection(db!, "announcements"), where("mosqueId", "==", profile!.mosqueId), orderBy("publishedAt", "desc"), limit(100))),
          getDocs(query(collection(db!, "prayer_update_logs"), where("mosqueId", "==", profile!.mosqueId), orderBy("createdAt", "desc"), limit(100))),
        ]);
        if (!active || !mosqueSnap.exists()) return;
        const serialize = (value: unknown): any => {
          if (!value || typeof value !== "object") return value;
          if ("toDate" in value && typeof value.toDate === "function") return value.toDate().toISOString();
          if (Array.isArray(value)) return value.map(serialize);
          return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serialize(item)]));
        };
        const data = serialize(mosqueSnap.data());
        setMosque({ id: mosqueSnap.id, ...data });
        setTimings(scheduleSnap.exists() ? serialize(scheduleSnap.data()).timings : calculateMoradabadPrayers());
        setEvents(eventSnap.docs.map((item) => ({ id: item.id, ...serialize(item.data()) })));
        setAnnouncements(announcementSnap.docs.map((item) => ({ id: item.id, ...serialize(item.data()) })));
        setLogs(logSnap.docs.map((item) => { const log = serialize(item.data()); return { id: item.id, type: "Prayer timings", summary: "Azaan and Jamaat schedule updated", createdAt: log.createdAt, actor: log.updatedBy }; }));
      } catch (error) {
        console.error("Unable to load assigned mosque", error);
        setNotice("Live mosque records could not be loaded. Check the assigned claims and Firestore indexes.");
      }
    }
    loadAssignedMosque();
    return () => { active = false; };
  }, [profile?.mosqueId]);

  async function logout() { await clearZimmedarSession(); if (auth) await signOut(auth); router.push("/zimmedar/login"); router.refresh(); }
  function addLog(type: string, summary: string) { setLogs((current) => [{ id: crypto.randomUUID(), type, summary, createdAt: new Date().toISOString(), actor: displayName }, ...current]); }

  return <div className="min-h-screen bg-[#f4f5f1] dark:bg-[#071915]">
    <header className="sticky top-0 z-40 border-b bg-white/80 backdrop-blur-xl dark:bg-emerald-950/80"><div className="flex h-[70px] items-center justify-between px-4 sm:px-6"><div className="flex items-center gap-3"><button className="icon-button lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open portal navigation"><Menu size={18} /></button><Logo /></div><div className="flex items-center gap-3"><span className="hidden items-center gap-1.5 rounded-full border border-emerald-700/15 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200 sm:inline-flex"><BadgeCheck size={12} />Verified account</span><div className="hidden text-right sm:block"><p className="text-xs font-bold">{displayName}</p><p className="text-[10px] text-slate-400">{mosque.name}</p></div><button onClick={logout} className="icon-button" aria-label="Sign out"><LogOut size={16} /></button></div></div></header>
    <div className="flex"><aside className={cn("fixed inset-y-0 left-0 z-50 w-[270px] border-r bg-white p-4 transition-transform dark:bg-[#0b241e] lg:sticky lg:top-[70px] lg:z-10 lg:h-[calc(100vh-70px)] lg:translate-x-0", menuOpen ? "translate-x-0" : "-translate-x-full")}><div className="mb-5 flex items-center justify-between px-2 lg:hidden"><Logo /><button className="icon-button" onClick={() => setMenuOpen(false)}><X size={17} /></button></div><div className="rounded-2xl bg-emerald-950 p-4 text-white dark:bg-champagne dark:text-emerald-950"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-champagne dark:text-emerald-950/60">Assigned mosque</p><p className="mt-2 font-display font-bold">{mosque.name}</p><p className="mt-1 text-[10px] text-white/50 dark:text-emerald-950/60">{mosque.locality} · ID {mosque.id.replace("mcm-demo-", "DEMO-").toUpperCase()}</p></div><nav className="mt-5 space-y-1" aria-label="Zimmedar portal">{nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setMenuOpen(false); }} className={cn("flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold text-slate-500 transition hover:bg-emerald-950/5 hover:text-emerald-950 dark:hover:bg-white/5 dark:hover:text-white", tab === id && "bg-emerald-950 text-white hover:bg-emerald-950 hover:text-white dark:bg-champagne dark:text-emerald-950 dark:hover:bg-champagne dark:hover:text-emerald-950")}><Icon size={17} />{label}</button>)}</nav><div className="absolute bottom-5 left-4 right-4 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><div className="flex gap-2"><ShieldCheck size={15} className="shrink-0 text-emerald-700 dark:text-champagne" /><p className="text-[10px] leading-4 text-slate-500">Only your assigned mosque is accessible. Privileged updates are validated on the server.</p></div></div></aside>{menuOpen && <button className="fixed inset-0 z-40 bg-emerald-950/40 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"><div className="mx-auto max-w-6xl">
        {!isFirebaseConfigured && <div className="mb-6 flex gap-3 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"><CircleAlert size={17} className="mt-0.5 shrink-0" /><p><strong>Design preview mode.</strong> Changes are saved only in this page session and are not published. Connect Firebase and sign in with an approved account to use live publishing.</p></div>}
        {notice && <div className="mb-6 flex items-center gap-2 rounded-2xl border border-emerald-600/20 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-100"><CheckCircle2 size={17} />{notice}</div>}
        {tab === "overview" && <Overview timings={timings} events={events} logs={logs} setTab={setTab} mosqueName={mosque.name} />}
        {tab === "timings" && <TimingEditor timings={timings} onSave={(next) => { setTimings(next); addLog("Prayer timings", "Azaan and Jamaat schedule updated"); setNotice(isFirebaseConfigured ? "Prayer timings published to your mosque." : "Preview timings updated for this session only; nothing was published."); }} />}
        {tab === "events" && <EventManager events={events} mosqueName={mosque.name} onCreate={(event) => { setEvents((current) => [event, ...current]); addLog("Mosque event", event.title); setNotice(isFirebaseConfigured ? "Mosque event submitted for publication." : "Preview event added for this session only; nothing was published."); }} />}
        {tab === "announcements" && <AnnouncementManager announcements={announcements} onCreate={(title, body, priority) => { setAnnouncements((current) => [{ id: crypto.randomUUID(), mosqueId: mosque.id, title, body, priority, publishedAt: new Date().toISOString() }, ...current]); addLog("Announcement", title); setNotice(isFirebaseConfigured ? "Announcement published to your mosque." : "Preview announcement added for this session only; nothing was published."); }} />}
        {tab === "history" && <History logs={logs} />}
        {tab === "account" && <AccountStatus displayName={displayName} mosqueName={mosque.name} mosqueId={profile?.mosqueId ?? mosque.id} />}
      </div></main>
    </div>
  </div>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) { return <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">{eyebrow}</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-.04em]">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p></div>{action}</div>; }

function Overview({ timings, events, logs, setTab, mosqueName }: { timings: DailyPrayers; events: MosqueEvent[]; logs: UpdateLog[]; setTab: (tab: Tab) => void; mosqueName: string }) { return <><PageHeader eyebrow="Zimmedar portal" title={`Assalamu alaikum`} description={`Manage verified public information for ${mosqueName}.`} action={<button className="primary-button" onClick={() => setTab("timings")}>Update prayer times</button>} /><div className="grid gap-4 sm:grid-cols-3"><StatCard icon={Clock3} label="Today’s Fajr Jamaat" value={displayClock(timings.fajr.jamaat)} /><StatCard icon={CalendarDays} label="Mosque events" value={String(events.length)} /><StatCard icon={ShieldCheck} label="Account status" value="Verified" /> </div><div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]"><PrayerTimesPanel timings={timings} source="mosque-verified" mosqueName={mosqueName} /><div className="space-y-5"><div className="solid-card rounded-[26px] p-5"><h3 className="font-display font-bold">Quick actions</h3><div className="mt-4 space-y-2"><QuickButton icon={Clock3} label="Update Azaan & Jamaat" onClick={() => setTab("timings")} /><QuickButton icon={CalendarDays} label="Add mosque event" onClick={() => setTab("events")} /><QuickButton icon={Megaphone} label="Publish announcement" onClick={() => setTab("announcements")} /><QuickButton icon={Settings} label="Account & verification status" onClick={() => setTab("account")} /></div></div><div className="solid-card rounded-[26px] p-5"><div className="flex items-center gap-2"><Sparkles size={16} className="text-champagne-dark" /><h3 className="font-display font-bold">Recent activity</h3></div><div className="mt-4 space-y-4">{logs.slice(0, 3).map((log) => <div key={log.id} className="border-l-2 border-champagne pl-3"><p className="text-xs font-bold">{log.type}</p><p className="mt-1 text-[11px] text-slate-500">{log.summary}</p><p className="mt-1 text-[9px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(log.createdAt))}</p></div>)}</div></div></div></div></>; }

function StatCard({ icon: Icon, label, value }: { icon: typeof Clock3; label: string; value: string }) { return <div className="solid-card rounded-[24px] p-5"><div className="flex items-center justify-between"><p className="text-xs font-medium text-slate-500">{label}</p><Icon size={17} className="text-champagne-dark" /></div><p className="mt-4 font-display text-2xl font-bold tracking-tight">{value}</p></div>; }
function QuickButton({ icon: Icon, label, onClick }: { icon: typeof Clock3; label: string; onClick: () => void }) { return <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border bg-white/50 p-3.5 text-left text-xs font-bold transition hover:border-champagne dark:bg-white/[.025]"><Icon size={16} className="text-emerald-700 dark:text-champagne" />{label}<ChevronRight size={14} className="ml-auto text-slate-400" /></button>; }

function TimingEditor({ timings, onSave }: { timings: DailyPrayers; onSave: (timings: DailyPrayers) => void }) {
  const [draft, setDraft] = useState<DailyPrayers>(timings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(timings);
  function update(name: PrayerName, field: "azaan" | "jamaat", value: string) { setDraft((current) => ({ ...current, [name]: { ...current[name], [field]: value || undefined } })); }
  async function publish() { setError(""); setBusy(true); try { if (functions) { const callable = httpsCallable(functions, "updatePrayerTimes"); await callable({ timings: draft }); } onSave(draft); } catch (cause) { setError(cause instanceof Error ? cause.message : "Publishing failed. No changes were saved."); } finally { setBusy(false); } }
  return <><PageHeader eyebrow="Daily schedule" title="Azaan & Jamaat timings" description="Set congregation times separately from Azaan. Every published update stores old values, new values, actor and timestamp." action={<button disabled={!dirty || busy} onClick={publish} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}{isFirebaseConfigured ? "Publish verified timings" : "Apply to preview"}</button>} />
    <div className="solid-card overflow-hidden rounded-[28px]"><div className="hidden grid-cols-[1fr_1fr_1fr] gap-4 border-b bg-emerald-950/[.025] px-6 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400 dark:bg-white/[.025] sm:grid"><span>Prayer</span><span>Azaan time</span><span>Jamaat time</span></div><div className="divide-y">{PRAYER_ORDER.map((name) => <div key={name} className="grid gap-3 p-5 sm:grid-cols-[1fr_1fr_1fr] sm:items-center sm:gap-4 sm:px-6"><div><p className="text-sm font-bold">{PRAYER_LABELS[name].en}</p><p className="mt-0.5 font-serif text-[11px] text-slate-400">{PRAYER_LABELS[name].arabic}</p></div><label><span className="label sm:hidden">Azaan</span><input type="time" value={draft[name].azaan} onChange={(e) => update(name, "azaan", e.target.value)} className="field" required /></label><label><span className="label sm:hidden">Jamaat</span><input type="time" value={draft[name].jamaat ?? ""} onChange={(e) => update(name, "jamaat", e.target.value)} disabled={name === "sunrise"} className="field disabled:opacity-40" placeholder="Not applicable" /></label></div>)}</div></div>
    <div className="mt-5 flex gap-3 rounded-2xl border border-champagne/30 bg-champagne/10 p-4 text-xs leading-5 text-slate-600 dark:text-slate-300"><CircleAlert size={16} className="mt-0.5 shrink-0 text-champagne-dark" /><p>Sunrise is displayed for information and has no Jamaat. Your mosque remains responsible for checking every time before publication. Calculated city estimates are never presented as your verified congregation schedule.</p></div>{error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
  </>;
}

function EventManager({ events, mosqueName, onCreate }: { events: MosqueEvent[]; mosqueName: string; onCreate: (event: MosqueEvent) => void }) {
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", date: "", startTime: "", endTime: "", venue: mosqueName, status: "published" as const });
  async function submit(e: React.FormEvent) { e.preventDefault(); setBusy(true); try { if (functions) { const callable = httpsCallable(functions, "createMosqueEvent"); await callable(form); } onCreate({ ...form, id: crypto.randomUUID(), mosqueId: "current" }); setForm({ title: "", description: "", date: "", startTime: "", endTime: "", venue: mosqueName, status: "published" }); setShowForm(false); } finally { setBusy(false); } }
  return <><PageHeader eyebrow="Mosque only" title="Events at your mosque" description="These events belong only to your assigned mosque. City-wide events are managed separately by the Super Admin." action={<button className="primary-button" onClick={() => setShowForm((v) => !v)}>{showForm ? <X size={16} /> : <Plus size={16} />}{showForm ? "Close" : "Add mosque event"}</button>} />
    {showForm && <form onSubmit={submit} className="solid-card mb-6 rounded-[28px] p-6"><h3 className="font-display text-lg font-bold">New mosque event</h3><div className="mt-5 grid gap-5 sm:grid-cols-2"><Input label="Event title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required /><Input label="Venue" value={form.venue} onChange={(v) => setForm({ ...form, venue: v })} required /><Input label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} required /><div className="grid grid-cols-2 gap-3"><Input label="Start time" type="time" value={form.startTime} onChange={(v) => setForm({ ...form, startTime: v })} required /><Input label="End time" type="time" value={form.endTime} onChange={(v) => setForm({ ...form, endTime: v })} /></div><label className="sm:col-span-2"><span className="label">Description</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="field min-h-28" required /></label></div><div className="mt-5 flex justify-end"><button disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}{isFirebaseConfigured ? "Submit event" : "Add to preview"}</button></div></form>}
    <div className="grid gap-4 md:grid-cols-2">{events.map((event) => <article key={event.id} className="solid-card rounded-[24px] p-5"><div className="flex items-center justify-between"><span className="pill">{event.status}</span><span className="text-xs text-slate-400">{event.date}</span></div><h3 className="mt-4 font-display text-lg font-bold">{event.title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{event.description}</p><p className="mt-4 text-xs text-slate-500">{event.startTime}{event.endTime ? `–${event.endTime}` : ""} · {event.venue}</p></article>)}</div>
  </>;
}

function AnnouncementManager({ announcements, onCreate }: { announcements: typeof DEMO_ANNOUNCEMENTS; onCreate: (title: string, body: string, priority: "normal" | "important" | "emergency") => void }) {
  const [form, setForm] = useState({ title: "", body: "", priority: "normal" as "normal" | "important" | "emergency" });
  async function submit(e: React.FormEvent) { e.preventDefault(); if (functions) { const callable = httpsCallable(functions, "publishAnnouncement"); await callable(form); } onCreate(form.title, form.body, form.priority); setForm({ title: "", body: "", priority: "normal" }); }
  return <><PageHeader eyebrow="Community updates" title="Mosque announcements" description="Keep announcements clear and relevant. Emergency notifications should be reserved for genuinely urgent community information." /><div className="grid gap-6 lg:grid-cols-[380px_1fr]"><form onSubmit={submit} className="solid-card h-fit rounded-[26px] p-6"><h3 className="font-display font-bold">New announcement</h3><div className="mt-5 space-y-4"><Input label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required /><label><span className="label">Priority</span><select className="field" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as typeof form.priority })}><option value="normal">Normal</option><option value="important">Important</option><option value="emergency">Emergency</option></select></label><label><span className="label">Message</span><textarea className="field min-h-32" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required maxLength={600} /></label><p className="text-right text-[10px] text-slate-400">{form.body.length}/600</p><button className="primary-button w-full"><Megaphone size={16} />{isFirebaseConfigured ? "Publish announcement" : "Add to preview"}</button></div></form><div className="space-y-4">{announcements.map((item) => <article key={item.id} className="solid-card rounded-[24px] p-5"><div className="flex items-center justify-between"><span className={cn("pill", item.priority === "emergency" && "border-rose-400/30 text-rose-600", item.priority === "important" && "border-champagne/40 text-champagne-dark")}>{item.priority}</span><time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(item.publishedAt))}</time></div><h3 className="mt-3 font-display font-bold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{item.body}</p></article>)}</div></div></>;
}

function History({ logs }: { logs: UpdateLog[] }) { return <><PageHeader eyebrow="Accountability" title="Update history" description="A local view of your recent activity. Production audit records are append-only and include old/new values, actor and server timestamp." /><div className="solid-card overflow-hidden rounded-[26px]"><div className="overflow-x-auto"><table className="w-full min-w-[650px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]"><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">Type</th><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">Change</th><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">By</th><th className="table-cell text-[10px] uppercase tracking-wider text-slate-400">Timestamp</th></tr></thead><tbody>{logs.map((log) => <tr key={log.id}><td className="table-cell font-bold">{log.type}</td><td className="table-cell text-slate-500">{log.summary}</td><td className="table-cell text-slate-500">{log.actor}</td><td className="table-cell text-xs text-slate-500">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(log.createdAt))}</td></tr>)}</tbody></table></div></div></>; }

function AccountStatus({ displayName, mosqueName, mosqueId }: { displayName: string; mosqueName: string; mosqueId: string }) { return <><PageHeader eyebrow="Permissions" title="Account & verification" description="Your access is limited to one assigned mosque and remains subject to annual re-verification." /><div className="grid gap-5 md:grid-cols-2"><div className="solid-card rounded-[26px] p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800"><BadgeCheck size={20} /></span><div><p className="font-display font-bold">Verified Zimmedar</p><p className="text-xs text-slate-500">Active account</p></div></div><dl className="mt-6 space-y-4 text-sm"><InfoRow label="Name" value={displayName} /><InfoRow label="Assigned mosque" value={mosqueName} /><InfoRow label="Mosque ID" value={mosqueId} /><InfoRow label="Role" value="Zimmedar" /><InfoRow label="Annual re-verification" value="Required" /></dl></div><div className="solid-card rounded-[26px] p-6"><ShieldCheck size={23} className="text-champagne-dark" /><h3 className="mt-4 font-display text-lg font-bold">Account security</h3><p className="mt-2 text-sm leading-6 text-slate-500">Sign-in uses your verified email/password or Google account. Never share your password or verification links. Contact the Super Admin to recover access, change your registered email or mobile number, or transfer responsibility to another committee representative.</p><div className="mt-5 rounded-2xl border bg-emerald-950/[.025] p-4 text-xs leading-5 text-slate-500 dark:bg-white/[.025]">Suspension, revocation and responsibility transfer are recorded in the private security audit trail.</div></div></div></>; }
function InfoRow({ label, value }: { label: string; value: string }) { return <div className="flex justify-between gap-4 border-b pb-3"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>; }
function Input({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) { return <label><span className="label">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="field" required={required} /></label>; }
