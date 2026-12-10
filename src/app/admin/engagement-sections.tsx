"use client";

import { useState } from "react";
import { Archive, Bell, CalendarDays, Check, Edit3, Globe2, MapPin, Megaphone, Plus, Send, Trash2 } from "lucide-react";
import type { Announcement, GlobalEvent, MosqueEvent } from "@/lib/types";
import type { SectionProps } from "./management-sections";
import { Input, Modal, PageTitle } from "./management-sections";
import { StatusBadge } from "./zimmedar-section";

export function EventsSection({ state, setState, notify, audit, call }: SectionProps) {
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", date: "", startTime: "", endTime: "", venue: "", status: "published" as const });
  async function moderate(event: MosqueEvent, status: "published" | "archived") {
    try {
      await call("moderateMosqueEvent", { eventId: event.id, status });
      setState((current) => ({ ...current, mosqueEvents: current.mosqueEvents.map((item) => item.id === event.id ? { ...item, status } : item) }));
      audit(`mosque_event.${status}`, "mosque_event", event.id);
      notify(`Mosque event ${status}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The mosque event could not be updated.");
    }
  }
  async function removeMosqueEvent(event: MosqueEvent) {
    if (!confirm(`Remove “${event.title}”?`)) return;
    try {
      await call("deleteMosqueEvent", { eventId: event.id });
      setState((current) => ({ ...current, mosqueEvents: current.mosqueEvents.filter((item) => item.id !== event.id) }));
      audit("mosque_event.deleted", "mosque_event", event.id);
      notify("Mosque event removed.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The mosque event could not be removed.");
    }
  }
  async function createGlobal(e: React.FormEvent) {
    e.preventDefault();
    const draft: GlobalEvent = { ...form, id: `global-${Date.now().toString(36)}`, city: "Moradabad" };
    try {
      const result = await call("saveGlobalEvent", { event: draft }) as { event: GlobalEvent };
      const event = result.event ?? draft;
      setState((current) => ({ ...current, globalEvents: [event, ...current.globalEvents] }));
      audit("global_event.created", "global_event", event.id, undefined, { title: event.title, status: event.status });
      notify("Global city event published.");
      setCreating(false);
      setForm({ title: "", description: "", date: "", startTime: "", endTime: "", venue: "", status: "published" });
    } catch (error) {
      notify(error instanceof Error ? error.message : "The global event could not be published.");
    }
  }
  async function removeGlobal(event: GlobalEvent) {
    if (!confirm(`Remove “${event.title}”?`)) return;
    try {
      await call("deleteGlobalEvent", { eventId: event.id });
      setState((current) => ({ ...current, globalEvents: current.globalEvents.filter((item) => item.id !== event.id) }));
      audit("global_event.deleted", "global_event", event.id);
      notify("Global event removed.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The global event could not be removed.");
    }
  }
  return <><PageTitle eyebrow="Two separate systems" title="Event management" description="Mosque events are owned by verified Mosque Managers. Global city events are created only here by the Super Admin and are not attached to an individual mosque." action={<button className="primary-button" onClick={() => setCreating(true)}><Plus size={16} />Create global city event</button>} />
    <section><div className="mb-4 flex items-center gap-2"><Globe2 size={17} className="text-champagne-dark" /><h2 className="font-display text-lg font-bold">Global city events</h2><span className="pill">{state.globalEvents.length}</span></div><div className="grid gap-4 lg:grid-cols-2">{state.globalEvents.map((event) => <article key={event.id} className="solid-card rounded-[24px] p-5"><div className="flex items-start justify-between"><div><StatusBadge status={event.status} /><h3 className="mt-3 font-display font-bold">{event.title}</h3></div><button className="icon-button !h-8 !w-8 hover:!text-rose-600" onClick={() => removeGlobal(event)} aria-label="Delete global event"><Trash2 size={13} /></button></div><p className="mt-2 text-xs leading-5 text-slate-500">{event.description}</p><p className="mt-4 text-[10px] text-slate-400">{event.date} · {event.startTime} · {event.venue}</p></article>)}</div></section>
    <section className="mt-9"><div className="mb-4 flex items-center gap-2"><MapPin size={17} className="text-emerald-700" /><h2 className="font-display text-lg font-bold">Mosque events</h2><span className="pill">{state.mosqueEvents.length}</span></div><div className="solid-card overflow-hidden rounded-[26px]"><div className="overflow-x-auto"><table className="w-full min-w-[760px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]">{["Event", "Mosque", "Schedule", "Status", "Moderation"].map((h) => <th key={h} className="table-cell !py-3 text-[9px] uppercase tracking-wider text-slate-400">{h}</th>)}</tr></thead><tbody>{state.mosqueEvents.map((event) => { const mosque = state.mosques.find((m) => m.id === event.mosqueId); return <tr key={event.id}><td className="table-cell"><p className="font-bold">{event.title}</p><p className="mt-1 max-w-xs truncate text-[10px] text-slate-400">{event.description}</p></td><td className="table-cell text-xs">{mosque?.name ?? event.mosqueId}</td><td className="table-cell text-xs text-slate-500">{event.date}<br />{event.startTime}–{event.endTime}</td><td className="table-cell"><StatusBadge status={event.status} /></td><td className="table-cell"><div className="flex gap-1">{event.status !== "published" ? <button className="icon-button !h-8 !w-8 !text-emerald-700" onClick={() => moderate(event, "published")} aria-label="Publish event"><Check size={13} /></button> : <button className="secondary-button !min-h-8 !px-3 !py-1 !text-[9px]" onClick={() => moderate(event, "archived")}>Archive</button>}<button className="icon-button !h-8 !w-8 hover:!text-rose-600" onClick={() => removeMosqueEvent(event)} aria-label="Delete event"><Trash2 size={13} /></button></div></td></tr>; })}</tbody></table></div></div></section>
    {creating && <Modal title="Create global city event" onClose={() => setCreating(false)}><form onSubmit={createGlobal}><div className="grid gap-4 sm:grid-cols-2"><Input label="Event title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required /><Input label="Venue" value={form.venue} onChange={(v) => setForm({ ...form, venue: v })} required /><Input label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} required /><div className="grid grid-cols-2 gap-3"><Input label="Start" type="time" value={form.startTime} onChange={(v) => setForm({ ...form, startTime: v })} required /><Input label="End" type="time" value={form.endTime} onChange={(v) => setForm({ ...form, endTime: v })} /></div><label className="sm:col-span-2"><span className="label">Description</span><textarea className="field min-h-28" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></label></div><div className="mt-6 flex justify-end gap-3"><button type="button" className="secondary-button" onClick={() => setCreating(false)}>Cancel</button><button className="primary-button"><Plus size={15} />Publish city event</button></div></form></Modal>}
  </>;
}

type AnnouncementForm = {
  id?: string;
  title: string;
  body: string;
  priority: "normal" | "important" | "emergency";
  status: "draft" | "published" | "archived";
  mosqueId: string;
  expiresAt: string;
};

const emptyAnnouncement: AnnouncementForm = {
  title: "",
  body: "",
  priority: "normal",
  status: "published",
  mosqueId: "",
  expiresAt: "",
};

export function AnnouncementsSection({ state, setState, notify, audit, call }: SectionProps) {
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<AnnouncementForm>(emptyAnnouncement);
  const [busy, setBusy] = useState(false);

  function startCreate() {
    setEditing(null);
    setForm(emptyAnnouncement);
    setCreating(true);
  }

  function startEdit(announcement: Announcement) {
    setEditing(announcement);
    setForm({
      id: announcement.id,
      title: announcement.title,
      body: announcement.body,
      priority: announcement.priority,
      status: announcement.status ?? "published",
      mosqueId: announcement.mosqueId ?? "",
      expiresAt: announcement.expiresAt
        ? new Date(announcement.expiresAt).toISOString().slice(0, 16)
        : "",
    });
    setCreating(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = {
        ...(form.id ? { id: form.id } : {}),
        title: form.title.trim(),
        body: form.body.trim(),
        priority: form.priority,
        status: form.status,
        mosqueId: form.mosqueId || null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      };
      const result = await call("saveAnnouncement", { announcement: payload }) as { announcement?: Announcement };
      if (!result.announcement) throw new Error("The server did not return the saved announcement.");
      const saved = result.announcement;
      setState((current) => ({
        ...current,
        announcements: current.announcements.some((item) => item.id === saved.id)
          ? current.announcements.map((item) => item.id === saved.id ? saved : item)
          : [saved, ...current.announcements],
      }));
      audit(editing ? "announcement.updated" : "announcement.created", "announcement", saved.id, undefined, {
        title: saved.title,
        status: saved.status,
        mosqueId: saved.mosqueId ?? null,
      });
      notify(saved.status === "published" ? "Announcement published to its selected public surface." : "Announcement saved with its current publication status.");
      setCreating(false);
      setEditing(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The announcement could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(announcement: Announcement, status: "published" | "archived") {
    try {
      await call("setAnnouncementStatus", { announcementId: announcement.id, status });
      setState((current) => ({
        ...current,
        announcements: current.announcements.map((item) => item.id === announcement.id ? { ...item, status } : item),
      }));
      audit(`announcement.${status}`, "announcement", announcement.id);
      notify(status === "published" ? "Announcement republished." : "Announcement archived and removed from public surfaces.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The announcement status could not be changed.");
    }
  }

  async function remove(announcement: Announcement) {
    if (!confirm(`Permanently remove “${announcement.title}”?`)) return;
    try {
      await call("deleteAnnouncement", { announcementId: announcement.id });
      setState((current) => ({
        ...current,
        announcements: current.announcements.filter((item) => item.id !== announcement.id),
      }));
      audit("announcement.deleted", "announcement", announcement.id);
      notify("Announcement removed.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The announcement could not be removed.");
    }
  }

  return <>
    <PageTitle
      eyebrow="Public communication"
      title="Announcement management"
      description="Publish mosque-specific or city-wide announcements. These are public website records, separate from FCM push notifications. Drafts and archived records never appear publicly."
      action={<button className="primary-button" onClick={startCreate}><Plus size={16} />New announcement</button>}
    />
    <div className="grid gap-4 lg:grid-cols-2">
      {state.announcements.map((announcement) => {
        const mosque = state.mosques.find((item) => item.id === announcement.mosqueId);
        const status = announcement.status ?? "published";
        return <article key={announcement.id} className="solid-card rounded-[24px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={status} />
              <span className="pill">{mosque ? mosque.name : "City-wide · Moradabad"}</span>
              <span className="pill">{announcement.priority}</span>
            </div>
            <button className="icon-button !h-8 !w-8 hover:!text-rose-600" onClick={() => void remove(announcement)} aria-label={`Delete ${announcement.title}`}><Trash2 size={13} /></button>
          </div>
          <h3 className="mt-4 font-display text-lg font-bold">{announcement.title}</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-500">{announcement.body}</p>
          <p className="mt-4 text-[10px] text-slate-400">
            {announcement.publishedAt ? `Published ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(announcement.publishedAt))}` : "Not published yet"}
            {announcement.expiresAt ? ` · Expires ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(announcement.expiresAt))}` : ""}
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button className="secondary-button !min-h-8 !px-3 !py-1 !text-[10px]" onClick={() => startEdit(announcement)}><Edit3 size={12} />Edit</button>
            {status === "published"
              ? <button className="secondary-button !min-h-8 !px-3 !py-1 !text-[10px]" onClick={() => void setStatus(announcement, "archived")}><Archive size={12} />Archive</button>
              : <button className="secondary-button !min-h-8 !px-3 !py-1 !text-[10px]" onClick={() => void setStatus(announcement, "published")}><Check size={12} />Publish</button>}
          </div>
        </article>;
      })}
    </div>
    {!state.announcements.length && <div className="rounded-[26px] border border-dashed p-12 text-center text-sm text-slate-400">No announcements yet. Create a city-wide notice or publish for a specific mosque.</div>}
    {creating && <Modal title={editing ? "Edit announcement" : "Create announcement"} onClose={() => { setCreating(false); setEditing(null); }}>
      <form onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Title" value={form.title} onChange={(value) => setForm({ ...form, title: value })} required />
          <label><span className="label">Public surface</span><select className="field" value={form.mosqueId} onChange={(event) => setForm({ ...form, mosqueId: event.target.value })}><option value="">City-wide · Moradabad</option>{state.mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name}</option>)}</select></label>
          <label><span className="label">Priority</span><select className="field" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as AnnouncementForm["priority"] })}><option value="normal">Normal</option><option value="important">Important</option><option value="emergency">Emergency</option></select></label>
          <label><span className="label">Publication status</span><select className="field" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as AnnouncementForm["status"] })}><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label>
          <label className="sm:col-span-2"><span className="label">Expiry (optional)</span><input type="datetime-local" className="field" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></label>
          <label className="sm:col-span-2"><span className="label">Message</span><textarea className="field min-h-32" maxLength={10_000} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} required /></label>
        </div>
        <p className="mt-4 text-[10px] leading-5 text-slate-400">Mosque announcements appear on that mosque’s page. City-wide announcements appear on the public home page. Publishing does not send an FCM notification; use Notifications for push delivery.</p>
        <div className="mt-6 flex justify-end gap-3"><button type="button" className="secondary-button" onClick={() => { setCreating(false); setEditing(null); }}>Cancel</button><button disabled={busy} className="primary-button">{busy ? "Saving…" : form.status === "published" ? "Publish announcement" : "Save announcement"}</button></div>
      </form>
    </Modal>}
  </>;
}

export function NotificationsSection({ state, setState, notify, audit, call }: SectionProps) {
  const [form, setForm] = useState({ title: "", body: "", audience: "mosque", mosqueId: state.mosques[0]?.id ?? "", priority: "normal" });
  async function send(e: React.FormEvent) {
    e.preventDefault();
    try {
      const result = await call("sendAdminNotification", form) as { notificationId?: string; messageId?: string };
      const record = { id: result.notificationId ?? `notification-${Date.now()}`, title: form.title, target: form.audience === "city" ? "Moradabad" : state.mosques.find((m) => m.id === form.mosqueId)?.name ?? "Selected mosque", audience: form.audience === "city" ? "City-wide" : "Mosque subscribers", status: "sent" as const, createdAt: new Date().toISOString(), delivered: 0 };
      setState((current) => ({ ...current, notifications: [record, ...current.notifications] }));
      audit("notification.requested", "notification", record.id, undefined, { title: form.title, audience: form.audience, messageId: result.messageId });
      notify("Notification accepted by Firebase Cloud Messaging.");
      setForm({ ...form, title: "", body: "" });
    } catch (error) {
      notify(error instanceof Error ? error.message : "The notification was not sent.");
    }
  }
  return <><PageTitle eyebrow="Firebase Cloud Messaging" title="Notification management" description="Send mosque-specific or city-wide announcements. Delivery depends on user consent, device permissions, topic subscription and FCM availability." />
    <div className="grid gap-6 xl:grid-cols-[420px_1fr]"><form onSubmit={send} className="solid-card h-fit rounded-[26px] p-6"><h2 className="font-display text-lg font-bold">Compose notification</h2><div className="mt-5 space-y-4"><Input label="Notification title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required /><label><span className="label">Audience</span><select className="field" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}><option value="mosque">Individual mosque subscribers</option><option value="city">All Moradabad city subscribers</option></select></label>{form.audience === "mosque" && <label><span className="label">Mosque</span><select className="field" value={form.mosqueId} onChange={(e) => setForm({ ...form, mosqueId: e.target.value })}>{state.mosques.map((mosque) => <option key={mosque.id} value={mosque.id}>{mosque.name}</option>)}</select></label>}<label><span className="label">Priority</span><select className="field" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="normal">Normal</option><option value="important">Important</option><option value="emergency">Emergency</option></select></label><label><span className="label">Message</span><textarea className="field min-h-28" maxLength={300} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></label><p className="text-right text-[10px] text-slate-400">{form.body.length}/300</p><button className="primary-button w-full"><Send size={15} />{state.notifications.length >= 0 ? "Review & send notification" : "Send"}</button><p className="text-[10px] leading-4 text-slate-400">No notification is represented as delivered until FCM returns a server result. Prayer alerts are not time-critical and should use tested local scheduling where required.</p></div></form>
      <div className="solid-card overflow-hidden rounded-[26px]"><div className="border-b p-5"><h2 className="font-display font-bold">Notification log & delivery reporting</h2></div><div className="divide-y">{state.notifications.map((item) => <div key={item.id} className="p-5"><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><StatusBadge status={item.status} /><span className="text-[9px] text-slate-400">{item.audience}</span></div><h3 className="mt-2 text-sm font-bold">{item.title}</h3><p className="mt-1 text-[10px] text-slate-400">{item.target} · {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}</p></div><div className="text-right"><p className="text-lg font-bold">{item.delivered ?? "—"}</p><p className="text-[9px] text-slate-400">delivery reports</p></div></div></div>)}</div></div>
    </div>
  </>;
}
