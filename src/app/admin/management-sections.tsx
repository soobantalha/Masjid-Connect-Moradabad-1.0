"use client";

import { useState } from "react";
import {
  Activity, ArrowLeft, ArrowRight, BadgeCheck, Bell, Building2, CalendarDays, Check,
  CheckCircle2, ChevronRight, CircleAlert, ClipboardCheck, Clock3, Edit3, ExternalLink,
  Eye, FileClock, Globe2, Info, MapPin, Megaphone, MonitorCheck, MoreHorizontal, Plus,
  RefreshCw, RotateCcw, Save, Search, ShieldAlert, ShieldCheck, Trash2, UserCheck,
  UserCog, UserMinus, Users, X, Zap,
} from "lucide-react";
import { mapsUrl } from "@/lib/data";
import { displayClock, PRAYER_ORDER } from "@/lib/prayer";
import { PRAYER_LABELS, type DailyPrayers, type GlobalEvent, type Mosque, type MosqueEvent, type PrayerName } from "@/lib/types";
import type { AdminState } from "./admin-types";
import { cn } from "@/lib/utils";

export interface SectionProps {
  state: AdminState;
  setState: React.Dispatch<React.SetStateAction<AdminState>>;
  notify: (message: string) => void;
  audit: (action: string, targetType: string, targetId: string, oldValues?: Record<string, unknown>, newValues?: Record<string, unknown>) => void;
  call: (name: string, payload: Record<string, unknown>) => Promise<unknown>;
  setTab: (tab: import("./admin-types").AdminTab) => void;
}

export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">{eyebrow}</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-.04em]">{title}</h1>{description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>}</div>{action}</div>;
}

export function MetricCard({ icon: Icon, label, value, note, tone = "emerald" }: { icon: typeof Building2; label: string; value: string; note: string; tone?: "emerald" | "gold" | "rose" | "blue" }) {
  const tones = { emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200", gold: "bg-champagne/20 text-champagne-dark", rose: "bg-rose-100 text-rose-700 dark:bg-rose-400/10 dark:text-rose-200", blue: "bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-200" };
  return <div className="solid-card rounded-[24px] p-5"><div className="flex items-start justify-between"><div className={cn("flex h-10 w-10 items-center justify-center rounded-2xl", tones[tone])}><Icon size={18} /></div><MoreHorizontal size={16} className="text-slate-300" /></div><p className="mt-5 text-xs font-medium text-slate-500">{label}</p><p className="mt-1 font-display text-3xl font-bold tracking-[-.04em]">{value}</p><p className="mt-2 text-[10px] leading-4 text-slate-400">{note}</p></div>;
}

export function OverviewSection({ state, setTab }: SectionProps) {
  const active = state.mosques.filter((m) => m.active).length;
  const pending = state.requests.filter((r) => r.status === "pending").length;
  return <>{
    <PageTitle eyebrow="Network overview" title="Good morning, Sooban Talha" description="A live operational summary of verified mosques, approvals, events and administrative activity." action={<button onClick={() => setTab("zimmedars")} className="primary-button"><ClipboardCheck size={16} />Review requests{pending > 0 && <span className="rounded-full bg-champagne px-2 py-0.5 text-[10px] text-emerald-950">{pending}</span>}</button>} />
  }<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><MetricCard icon={Building2} label="Total mosques" value={String(state.mosques.length)} note="Verified records in Moradabad" /><MetricCard icon={Activity} label="Active mosques" value={String(active)} note="Published and visible in directory" tone="gold" /><MetricCard icon={UserCog} label="Pending verification" value={String(pending)} note="Require independent committee confirmation" tone="rose" /><MetricCard icon={CalendarDays} label="Published events" value={String(state.mosqueEvents.filter((e) => e.status === "published").length + state.globalEvents.filter((e) => e.status === "published").length)} note="Mosque and city-wide records" tone="blue" /></div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_.75fr]"><div className="solid-card rounded-[26px] p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Attention required</p><h2 className="mt-1 font-display text-lg font-bold">Prayer update monitoring</h2></div><button onClick={() => setTab("prayers")} className="text-xs font-bold text-emerald-800 dark:text-champagne">Open monitor →</button></div><div className="mt-5 space-y-3">{state.mosques.map((mosque) => { const days = 99; const status = days >= state.settings.inactiveDays ? "Inactive" : days >= state.settings.warningDays ? "Needs attention" : days >= state.settings.reminderDays ? "Pending" : "Updated"; return <button key={mosque.id} onClick={() => setTab("prayers")} className="flex w-full items-center gap-3 rounded-2xl border bg-white/50 p-3.5 text-left transition hover:border-champagne dark:bg-white/[.02]"><span className={cn("h-2.5 w-2.5 rounded-full", status === "Updated" ? "bg-emerald-500" : status === "Pending" ? "bg-amber-400" : status === "Needs attention" ? "bg-orange-500" : "bg-rose-500")} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{mosque.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">Last update {days === 99 ? "not recorded" : `${days} day${days === 1 ? "" : "s"} ago`}</span></span><span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold", status === "Updated" ? "bg-emerald-50 text-emerald-700" : status === "Pending" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700")}>{status}</span></button>; })}</div></div>
      <div className="space-y-5"><div className="solid-card rounded-[26px] p-5"><p className="eyebrow">Quick actions</p><div className="mt-4 grid grid-cols-2 gap-2"><QuickAction icon={Plus} label="Create mosque" onClick={() => setTab("mosques")} /><QuickAction icon={UserCheck} label="Verify Zimmedar" onClick={() => setTab("zimmedars")} /><QuickAction icon={Globe2} label="City event" onClick={() => setTab("events")} /><QuickAction icon={Bell} label="Send notice" onClick={() => setTab("notifications")} /></div></div><div className="rounded-[26px] bg-emerald-950 p-5 text-white"><ShieldCheck size={21} className="text-champagne" /><h3 className="mt-3 font-display font-bold">Verification principle</h3><p className="mt-2 text-xs leading-6 text-white/55">Email/Google verifies identity — never mosque authority. Confirm independently with the committee before approving access.</p></div></div>
    </div>
    <div className="mt-6 solid-card rounded-[26px] p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Append-only trail</p><h2 className="mt-1 font-display text-lg font-bold">Recent administrative activity</h2></div><button onClick={() => setTab("security")} className="text-xs font-bold text-emerald-800 dark:text-champagne">Full audit log →</button></div><div className="mt-4 divide-y">{state.audit.slice(0, 5).map((entry) => <div key={entry.id} className="flex items-center gap-4 py-3.5"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-950/5 text-emerald-800 dark:bg-white/5 dark:text-champagne"><FileClock size={14} /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{entry.action.replaceAll("_", " ").replaceAll(".", " · ")}</p><p className="mt-0.5 text-[10px] text-slate-400">{entry.targetType} · {entry.targetId}</p></div><time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</time></div>)}</div></div>
  </>;
}

function QuickAction({ icon: Icon, label, onClick }: { icon: typeof Plus; label: string; onClick: () => void }) { return <button onClick={onClick} className="flex flex-col items-start gap-3 rounded-2xl border bg-white/50 p-3.5 text-left text-[11px] font-bold transition hover:border-champagne dark:bg-white/[.025]"><Icon size={16} className="text-emerald-700 dark:text-champagne" />{label}</button>; }

export function MosquesSection({ state, setState, notify, audit, call, setTab }: SectionProps) {
  const [editing, setEditing] = useState<Mosque | null>(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = state.mosques.filter((m) => `${m.name} ${m.id} ${m.locality}`.toLowerCase().includes(query.toLowerCase()));
  async function save(mosque: Mosque) {
    const exists = state.mosques.some((m) => m.id === mosque.id);
    try {
      const result = await call("saveMosque", { mosque }) as { mosque?: Mosque };
      const saved = result.mosque ?? mosque;
      setState((current) => ({ ...current, mosques: exists ? current.mosques.map((m) => m.id === saved.id ? saved : m) : [saved, ...current.mosques] }));
      audit(exists ? "mosque.updated" : "mosque.created", "mosque", saved.id, undefined, { name: saved.name, active: saved.active });
      notify(`${saved.name} ${exists ? "updated" : "created"} and saved to Firestore.`);
      setEditing(null); setCreating(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The mosque could not be saved.");
    }
  }
  async function toggle(mosque: Mosque) {
    await save({ ...mosque, active: !mosque.active });
  }
  async function remove(mosque: Mosque) {
    if (mosque.zimmedarId) return notify("This mosque has an assigned Zimmedar. Transfer or revoke that account before deletion.");
    if (!confirm(`Permanently delete ${mosque.name}? Deactivation is usually safer.`)) return;
    try {
      await call("deleteMosque", { mosqueId: mosque.id });
      setState((current) => ({ ...current, mosques: current.mosques.filter((m) => m.id !== mosque.id) }));
      audit("mosque.deleted", "mosque", mosque.id);
      notify(`${mosque.name} deleted.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The mosque could not be deleted.");
    }
  }
  return <><PageTitle eyebrow="Directory & governance" title="Mosque management" description="Create, verify, deactivate and safely remove mosque records. The same records power the web directory, events and reporting." action={<button onClick={() => setCreating(true)} className="primary-button"><Plus size={16} />Create mosque</button>} />
    <div className="solid-card overflow-hidden rounded-[26px]"><div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between"><div className="relative max-w-sm flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} className="field !min-h-10 !py-2 !pl-9 !text-xs" placeholder="Search name, ID or locality" /></div><p className="text-[10px] text-slate-400">{filtered.length} of {state.mosques.length} records</p></div><div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]">{["Mosque", "Location", "Zimmedar", "Verification", "Status", "Actions"].map((heading) => <th key={heading} className="table-cell !py-3 text-[9px] uppercase tracking-wider text-slate-400">{heading}</th>)}</tr></thead><tbody>{filtered.map((mosque) => <tr key={mosque.id}><td className="table-cell"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-950 text-champagne"><Building2 size={15} /></span><div><p className="font-bold">{mosque.name}</p><p className="mt-0.5 font-mono text-[9px] text-slate-400">{mosque.id}</p></div></div></td><td className="table-cell"><p className="text-xs">{mosque.locality}</p><p className="mt-0.5 max-w-[200px] truncate text-[10px] text-slate-400">{mosque.address}</p></td><td className="table-cell text-xs">{mosque.zimmedarId ? <span className="inline-flex items-center gap-1 text-emerald-700"><UserCheck size={12} />Assigned</span> : <span className="text-slate-400">Unassigned</span>}</td><td className="table-cell"><span className={cn("pill !text-[9px]", mosque.verified ? "text-emerald-700" : "text-amber-700")}>{mosque.verified ? <BadgeCheck size={11} /> : <Clock3 size={11} />}{mosque.verified ? "Verified" : "Pending"}</span></td><td className="table-cell"><button onClick={() => toggle(mosque)} className={cn("rounded-full px-3 py-1 text-[9px] font-bold", mosque.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500")}>{mosque.active ? "Active" : "Inactive"}</button></td><td className="table-cell"><div className="flex gap-1"><button className="icon-button !h-8 !w-8" onClick={() => setEditing(mosque)} aria-label={`Edit ${mosque.name}`}><Edit3 size={13} /></button><a className="icon-button !h-8 !w-8" href={mapsUrl(mosque)} target="_blank" rel="noreferrer" aria-label="Open location"><ExternalLink size={13} /></a><button className="icon-button !h-8 !w-8 hover:!text-rose-600" onClick={() => remove(mosque)} aria-label={`Delete ${mosque.name}`}><Trash2 size={13} /></button></div></td></tr>)}</tbody></table></div></div>
    {(creating || editing) && <MosqueEditor mosque={editing} mosques={state.mosques} onClose={() => { setCreating(false); setEditing(null); }} onSave={save} />}
  </>;
}

function MosqueEditor({ mosque, mosques, onClose, onSave }: { mosque: Mosque | null; mosques: Mosque[]; onClose: () => void; onSave: (mosque: Mosque) => void }) {
  const [form, setForm] = useState<Mosque>(mosque ?? { id: `mcm-${Date.now().toString(36)}`, name: "", address: "", locality: "", city: "Moradabad", state: "Uttar Pradesh", verified: false, active: true, facilities: [] });
  const [error, setError] = useState("");
  function submit(e: React.FormEvent) { e.preventDefault(); const duplicate = mosques.find((m) => m.id !== form.id && (m.name.trim().toLowerCase() === form.name.trim().toLowerCase() || (form.latitude && m.latitude === form.latitude && m.longitude === form.longitude) || m.address.trim().toLowerCase() === form.address.trim().toLowerCase())); if (duplicate) return setError(`Possible duplicate: “${duplicate.name}” already uses this name, address or exact coordinates. Review before creating another record.`); if (form.googleMapsUrl && !/^https:\/\//.test(form.googleMapsUrl)) return setError("Google Maps URL must begin with https://"); onSave({ ...form, name: form.name.trim(), address: form.address.trim() }); }
  return <Modal title={mosque ? "Edit mosque" : "Create mosque"} onClose={onClose}><form onSubmit={submit}><div className="grid gap-4 sm:grid-cols-2"><Input label="Mosque name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required /><Input label="Locality" value={form.locality} onChange={(v) => setForm({ ...form, locality: v })} required /><div className="sm:col-span-2"><Input label="Full postal address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} required /></div><Input label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} required /><Input label="State" value={form.state} onChange={(v) => setForm({ ...form, state: v })} required /><Input label="Postal code" value={form.postalCode ?? ""} onChange={(v) => setForm({ ...form, postalCode: v })} /><Input label="Public official phone" value={form.phone ?? ""} onChange={(v) => setForm({ ...form, phone: v })} /><Input label="Latitude (optional)" value={form.latitude?.toString() ?? ""} onChange={(v) => setForm({ ...form, latitude: v ? Number(v) : undefined })} /><Input label="Longitude (optional)" value={form.longitude?.toString() ?? ""} onChange={(v) => setForm({ ...form, longitude: v ? Number(v) : undefined })} /><div className="sm:col-span-2"><Input label="Google Maps URL (optional)" value={form.googleMapsUrl ?? ""} onChange={(v) => setForm({ ...form, googleMapsUrl: v })} /></div><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} className="accent-emerald-900" />Verified by Super Admin</label><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-emerald-900" />Active in public directory</label></div>{error && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">{error}</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button"><Save size={15} />{mosque ? "Save changes" : "Create mosque"}</button></div></form></Modal>;
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) { return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-emerald-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}><div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl dark:bg-[#103229]"><div className="mb-6 flex items-center justify-between"><div><p className="eyebrow">Super Admin</p><h2 className="mt-1 font-display text-xl font-bold">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={17} /></button></div>{children}</div></div>; }
export function Input({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) { return <label><span className="label">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="field" required={required} /></label>; }
