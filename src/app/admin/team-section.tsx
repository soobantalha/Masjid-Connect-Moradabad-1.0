"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Check, CircleAlert, Copy, Crown, LoaderCircle, Mail, Pencil, Plus, ShieldCheck, Trash2, UserPlus, Users, X } from "lucide-react";
import { ADMIN_PERMISSION_DEFINITIONS, ADMIN_ROLE_PRESETS, adminRoleLabel, normalizeAdminPermissions, type AdminPermission, type AdminRole } from "@/lib/admin-permissions";
import { useAdmin } from "./admin-context";
import { cn } from "@/lib/utils";

interface TeamMember {
  id: string;
  displayName: string;
  email: string;
  role: AdminRole;
  permissions: AdminPermission[];
  status: "active" | "suspended";
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

const roleOptions: { id: Exclude<AdminRole, "super_admin">; label: string; description: string }[] = [
  { id: "verifier", label: "Mosque Verifier", description: "Approve managers, request evidence and view reports." },
  { id: "editor", label: "Content Editor", description: "Manage mosques, events, announcements and prayer times." },
  { id: "analyst", label: "Report Analyst", description: "Read reports and analytics without changing records." },
  { id: "custom", label: "Custom Access", description: "Choose exactly which controls this person receives." },
];

export function TeamSection({ notify }: { notify: (message: string) => void }) {
  const admin = useAdmin();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    displayName: "",
    email: "",
    role: "verifier" as Exclude<AdminRole, "super_admin">,
    permissions: [...ADMIN_ROLE_PRESETS.verifier] as AdminPermission[],
    status: "active" as "active" | "suspended",
  });

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/team", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Team members could not be loaded.");
      setMembers(Array.isArray(result.members) ? result.members : []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Team members could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function openNew() {
    setEditing(null);
    setForm({ displayName: "", email: "", role: "verifier", permissions: [...ADMIN_ROLE_PRESETS.verifier], status: "active" });
    setShowForm(true);
    setError("");
  }

  function openEdit(member: TeamMember) {
    setEditing(member);
    setForm({
      displayName: member.displayName,
      email: member.email,
      role: member.role === "super_admin" ? "custom" : member.role,
      permissions: normalizeAdminPermissions(member.permissions),
      status: member.status,
    });
    setShowForm(true);
    setError("");
  }

  function chooseRole(role: Exclude<AdminRole, "super_admin">) {
    setForm((current) => ({
      ...current,
      role,
      permissions: role === "custom" ? current.permissions : [...ADMIN_ROLE_PRESETS[role]],
    }));
  }

  function togglePermission(permission: AdminPermission) {
    setForm((current) => ({
      ...current,
      role: "custom",
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission],
    }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", ...(editing ? { id: editing.id } : {}), ...form }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The team member could not be saved.");
      notify(editing ? "Team access updated." : "Team member invited. They can now sign in with this verified email.");
      setShowForm(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The team member could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(member: TeamMember) {
    const status = member.status === "active" ? "suspended" : "active";
    setBusy(true);
    try {
      const response = await fetch("/api/admin/team", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setStatus", id: member.id, status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The member status could not be changed.");
      notify(status === "active" ? "Team access restored." : "Team access suspended and sessions revoked.");
      await load();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "The member status could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string, success: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(success);
    } catch {
      notify("Clipboard access is unavailable. Copy the admin login address from your browser.",);
    }
  }

  function copyInvite(member: TeamMember) {
    const loginUrl = `${window.location.origin}/admin/login`;
    const text = `Assalamu alaikum ${member.displayName},\n\nYou have been invited as ${adminRoleLabel(member.role)} on Masjid Connect Moradabad.\nSign in: ${loginUrl}\nVerified email: ${member.email}\n\nUse “Continue with Google” with this verified email. If the owner provided an email/password account, use that sign-in instead.`;
    void copyText(text, "Invitation copied. Send it to the team member privately.");
  }

  async function remove(member: TeamMember) {
    if (!confirm(`Remove ${member.displayName} from the admin team?`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/team", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", id: member.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The member could not be removed.");
      notify("Team member removed.");
      await load();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "The member could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  if (!admin?.isSuperAdmin) {
    return <div className="solid-card rounded-[28px] p-8 text-center"><ShieldCheck className="mx-auto text-champagne-dark" /><h2 className="mt-4 font-display text-xl font-bold">Super Admin only</h2><p className="mt-2 text-sm text-slate-500">Only the owner can grant or change team access.</p></div>;
  }

  return <>
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="eyebrow">Owner controls</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-.04em]">Team & access</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Invite trusted people by their verified email, choose a role, and control exactly which admin tools they can use. Every change is audited.</p></div>
      <button onClick={openNew} className="primary-button"><UserPlus size={16} />Invite team member</button>
    </div>

    <div className="mb-6 grid gap-4 md:grid-cols-3">
      <Metric icon={Users} label="Team members" value={members.length} />
      <Metric icon={BadgeCheck} label="Active access" value={members.filter((member) => member.status === "active").length} />
      <Metric icon={Crown} label="Owner" value={admin.displayName || "Super Admin"} />
    </div>

    <section className="mb-6 solid-card rounded-[28px] p-5 sm:p-6" aria-labelledby="permission-matrix-title">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow">Access architecture</p><h2 id="permission-matrix-title" className="mt-1 font-display text-[21px] font-bold tracking-[-.03em]">Role & permission matrix</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-slate-500">Every privileged action is checked again on the server. These presets make delegated access readable before you grant it.</p></div>
        <span className="pill w-fit"><Crown size={12} />Super Admin has all permissions</span>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {roleOptions.map((role) => {
          const granted = role.id === "custom" ? [] : ADMIN_ROLE_PRESETS[role.id];
          return <article key={role.id} className="rounded-[22px] border bg-white/55 p-4 dark:bg-white/[.025]">
            <div className="flex items-start justify-between gap-2"><div><h3 className="font-display text-[16px] font-bold">{role.label}</h3><p className="mt-1 text-[10px] leading-4 text-slate-400">{role.description}</p></div><span className="rounded-full bg-emerald-950/[.05] px-2 py-1 text-[9px] font-bold dark:bg-white/[.06]">{role.id === "custom" ? "Flexible" : `${granted.length}/${ADMIN_PERMISSION_DEFINITIONS.length}`}</span></div>
            <ul className="mt-4 space-y-2">
              {ADMIN_PERMISSION_DEFINITIONS.map((permission) => {
                const allowed = role.id !== "custom" && granted.includes(permission.id);
                return <li key={permission.id} className={cn("flex items-center gap-2 text-[10px]", allowed ? "font-semibold text-emerald-800 dark:text-emerald-200" : "text-slate-400")}><span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full", allowed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15" : "bg-slate-100 dark:bg-white/[.05]")}>{allowed ? <Check size={10} /> : <span className="h-1 w-1 rounded-full bg-slate-300" />}</span>{permission.label}</li>;
              })}
            </ul>
          </article>;
        })}
      </div>
      <p className="mt-4 rounded-[16px] bg-emerald-950/[.035] p-3 text-[10px] leading-5 text-slate-500 dark:bg-white/[.035]"><strong className="text-emerald-900 dark:text-champagne">Security rule:</strong> Super Admin-only modules are Team & access and Security & audit. Custom Access starts with no permissions until you select each one explicitly.</p>
    </section>

    {error && <div className="mb-5 flex gap-2 rounded-2xl border border-rose-500/20 bg-rose-50 p-4 text-xs text-rose-800"><CircleAlert size={16} className="shrink-0" />{error}</div>}

    {showForm && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-emerald-950/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <form onSubmit={save} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[30px] border bg-white p-6 shadow-2xl dark:bg-[#103229] sm:p-8">
        <div className="flex items-start justify-between gap-4"><div><p className="eyebrow">Delegated administration</p><h2 className="mt-2 font-display text-2xl font-bold">{editing ? "Edit team access" : "Invite a team member"}</h2><p className="mt-2 text-xs leading-5 text-slate-500">They sign in at /admin/login with this verified email. No Super Admin claim is granted. Google sign-in works when this email is verified; email/password users must already exist in Firebase Authentication.</p></div><button type="button" onClick={() => setShowForm(false)} className="icon-button" aria-label="Close"><X size={17} /></button></div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <label><span className="label">Full name</span><input className="field" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required minLength={2} maxLength={120} placeholder="Team member name" /></label>
          <label><span className="label">Verified email</span><input className="field" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required disabled={Boolean(editing)} placeholder="name@example.com" /></label>
        </div>
        <div className="mt-6"><span className="label">Access role</span><div className="grid gap-3 sm:grid-cols-2">{roleOptions.map((role) => <button type="button" key={role.id} onClick={() => chooseRole(role.id)} className={cn("rounded-2xl border p-4 text-left transition", form.role === role.id ? "border-champagne bg-champagne/10 ring-2 ring-champagne/20" : "bg-white/50 hover:bg-white dark:bg-white/5")}><span className="flex items-center justify-between gap-3 text-sm font-bold">{role.label}{form.role === role.id && <Check size={15} className="text-emerald-700" />}</span><span className="mt-1 block text-[11px] leading-5 text-slate-500">{role.description}</span></button>)}</div></div>
        <div className="mt-6"><div className="flex items-center justify-between"><span className="label">Permissions</span><span className="text-[10px] text-slate-400">Choose custom to mix controls</span></div><div className="grid gap-2 sm:grid-cols-2">{ADMIN_PERMISSION_DEFINITIONS.map((permission) => <label key={permission.id} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5", form.permissions.includes(permission.id) ? "border-emerald-700/25 bg-emerald-50/70 dark:bg-emerald-400/5" : "bg-white/40 dark:bg-white/[.02]")}><input type="checkbox" checked={form.permissions.includes(permission.id)} onChange={() => togglePermission(permission.id)} className="mt-1 h-4 w-4 accent-emerald-800" /><span><span className="block text-xs font-bold">{permission.label}</span><span className="mt-1 block text-[10px] leading-4 text-slate-500">{permission.description}</span></span></label>)}</div></div>
        <div className="mt-7 flex justify-end gap-3"><button type="button" onClick={() => setShowForm(false)} className="secondary-button">Cancel</button><button disabled={busy || form.permissions.length === 0} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}{editing ? "Save access" : "Invite member"}</button></div>
      </form>
    </div>}

    {loading ? <div className="solid-card rounded-[28px] p-10 text-center"><LoaderCircle className="mx-auto animate-spin text-emerald-700" /></div> : <div className="grid gap-4">{members.map((member) => <article key={member.id} className="solid-card rounded-[26px] p-5 sm:p-6"><div className="flex flex-col gap-5 lg:flex-row lg:items-center"><div className="flex min-w-0 flex-1 items-start gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-950 text-sm font-bold text-champagne">{member.displayName.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-lg font-bold">{member.displayName}</h2><span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold uppercase", member.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700")}>{member.status}</span></div><p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><Mail size={12} />{member.email}</p><p className="mt-2 text-[11px] font-semibold text-emerald-800 dark:text-champagne">{adminRoleLabel(member.role)}</p><div className="mt-2 flex flex-wrap gap-1.5">{member.permissions.map((permission) => <span key={permission} className="rounded-full border bg-emerald-950/[.025] px-2.5 py-1 text-[9px] font-semibold text-slate-500 dark:bg-white/5">{ADMIN_PERMISSION_DEFINITIONS.find((item) => item.id === permission)?.label ?? permission}</span>)}</div></div></div><div className="flex shrink-0 flex-wrap gap-2"><button onClick={() => copyInvite(member)} className="secondary-button !min-h-10 !px-4 !text-xs"><Copy size={13} />Copy invite</button><button onClick={() => openEdit(member)} className="secondary-button !min-h-10 !px-4 !text-xs"><Pencil size={13} />Edit access</button><button onClick={() => void setStatus(member)} disabled={busy} className="secondary-button !min-h-10 !px-4 !text-xs">{member.status === "active" ? "Suspend" : "Restore"}</button><button onClick={() => void remove(member)} disabled={busy} className="icon-button hover:!text-rose-600" aria-label="Remove member"><Trash2 size={15} /></button></div></div></article>)}</div>}
    {!loading && members.length === 0 && <div className="solid-card rounded-[28px] p-12 text-center"><Users className="mx-auto text-champagne-dark" size={28} /><h2 className="mt-4 font-display text-xl font-bold">Build your trusted team</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Invite your first verifier, content editor or analyst. They will only see the controls you grant.</p><button onClick={openNew} className="primary-button mt-5"><Plus size={16} />Invite team member</button></div>}
  </>;
}

function Metric({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string | number }) {
  return <div className="solid-card rounded-[24px] p-5"><Icon size={18} className="text-champagne-dark" /><p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p><p className="mt-1 truncate font-display text-2xl font-bold">{value}</p></div>;
}
