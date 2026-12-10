"use client";

import { useState } from "react";
import { BadgeCheck, Check, ChevronRight, CircleAlert, Clock3, FileClock, Mail, Phone, RefreshCw, ShieldAlert, ShieldCheck, UserCheck, UserCog, UserMinus, X } from "lucide-react";
import type { ZimmedarRequest } from "@/lib/types";
import type { SectionProps } from "./management-sections";
import { Input, Modal, PageTitle } from "./management-sections";
import { cn } from "@/lib/utils";

type Request = ZimmedarRequest & { locality?: string; ownerUid?: string; mosqueId?: string | null };

export function ZimmedarsSection({ state, setState, notify, audit, call }: SectionProps) {
  const [selected, setSelected] = useState<Request | null>(null);
  const [reason, setReason] = useState("");
  const [filter, setFilter] = useState("all");
  const requests = state.requests.filter((request) => filter === "all" || request.status === filter);
  async function decide(request: Request, decision: "approved" | "rejected" | "evidence-requested") {
    try {
      const result = await call("reviewZimmedar", { requestId: request.id, decision, reason });
      if (!result) throw new Error("Administrator actions are unavailable.");
      const serverMosqueId = typeof result === "object" && "mosqueId" in result && typeof result.mosqueId === "string" ? result.mosqueId : null;
      setState((current) => ({
        ...current,
        requests: current.requests.map((item) => item.id === request.id ? { ...item, status: decision, mosqueId: serverMosqueId ?? item.mosqueId } : item),
        mosques: decision === "approved" && serverMosqueId ? [{ id: serverMosqueId, name: request.mosqueName, address: request.mosqueAddress, locality: request.locality ?? "Moradabad", city: "Moradabad", state: "Uttar Pradesh", phone: request.mosqueOfficialPhone, verified: true, active: true, zimmedarId: request.ownerUid, updatedAt: new Date().toISOString() }, ...current.mosques] : current.mosques,
      }));
      audit(`zimmedar.${decision}`, "zimmedar_request", request.id, { status: request.status }, { status: decision, reason: reason || undefined });
      notify(`Request ${decision.replace("-", " ")} saved and verified by the server.`);
      setSelected(null); setReason("");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The review could not be completed.");
    }
  }
  async function setStatus(request: Request, status: "suspended" | "revoked") {
    if (!confirm(`${status === "suspended" ? "Suspend" : "Revoke"} ${request.fullName}’s access?`)) return;
    try {
      const result = await call("setZimmedarAccountStatus", { uid: request.ownerUid ?? request.id, status });
      if (!result) throw new Error("Administrator actions are unavailable.");
      setState((current) => ({ ...current, requests: current.requests.map((item) => item.id === request.id ? { ...item, status } : item) }));
      audit(`zimmedar.${status}`, "zimmedar_request", request.id); notify(`${request.fullName} marked ${status} and the server session access was updated.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The account status could not be changed.");
    }
  }
  return <><PageTitle eyebrow="Critical security module" title="Zimmedar verification" description="Email/Google verifies account identity only. Independently contact the mosque committee and confirm the applicant’s authority before approval." />
    <div className="mb-5 flex flex-wrap gap-2">{["all", "pending", "evidence-requested", "approved", "rejected", "suspended", "revoked"].map((item) => <button key={item} onClick={() => setFilter(item)} className={cn("rounded-full border px-4 py-2 text-[10px] font-bold capitalize", filter === item ? "border-emerald-950 bg-emerald-950 text-white" : "bg-white/60 text-slate-500 dark:bg-white/5")}>{item.replace("-", " ")} {item === "pending" && `(${state.requests.filter((r) => r.status === "pending").length})`}</button>)}</div>
    <div className="grid gap-4">{requests.map((request) => <article key={request.id} className="solid-card rounded-[24px] p-5"><div className="flex flex-col gap-5 lg:flex-row lg:items-center"><div className="flex min-w-0 flex-1 items-start gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-950 text-sm font-bold text-champagne">{request.fullName.split(" ").map((n) => n[0]).slice(0, 2).join("")}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-display font-bold">{request.fullName}</h3><StatusBadge status={request.status} />{request.emailVerified && <span className="pill !text-[9px] text-emerald-700"><BadgeCheck size={10} />Email verified</span>}</div><p className="mt-1 text-xs text-slate-500">{request.position} · {request.mosqueName}</p><p className="mt-1 text-[10px] text-slate-400">{request.mosqueAddress}</p></div></div><div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[10px] text-slate-500 sm:grid-cols-3"><div><span className="block text-slate-400">Private mobile</span><span className="mt-1 flex items-center gap-1 font-semibold"><Phone size={10} />{request.mobilePrivate}</span></div><div><span className="block text-slate-400">Submitted</span><span className="mt-1 block font-semibold">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(request.createdAt))}</span></div><div><span className="block text-slate-400">Locality</span><span className="mt-1 block font-semibold">{request.locality ?? "Moradabad"}</span></div></div><div className="flex shrink-0 gap-2"><button className="secondary-button !min-h-10 !px-4 !text-xs" onClick={() => setSelected(request)}>Review</button>{(request.status === "approved" || request.status === "pending") && <button className="icon-button hover:!text-rose-600" onClick={() => setStatus(request, "suspended")} aria-label="Suspend account"><UserMinus size={15} /></button>}</div></div></article>)}</div>
    {requests.length === 0 && <div className="rounded-[26px] border border-dashed p-12 text-center text-sm text-slate-400">No requests in this status.</div>}
    {selected && <Modal title="Independent verification review" onClose={() => setSelected(null)}><div className="rounded-2xl border bg-amber-50 p-4 text-xs leading-5 text-amber-950"><div className="flex gap-2"><ShieldAlert size={16} className="mt-0.5 shrink-0" /><p><strong>Do not approve from the app alone.</strong> Contact the mosque committee using an independently sourced number, confirm the applicant’s role, and record your decision.</p></div></div><dl className="mt-5 grid gap-4 rounded-2xl border p-5 text-sm sm:grid-cols-2"><Detail label="Applicant" value={selected.fullName} /><Detail label="Private email" value={selected.email ?? "Legacy request"} /><Detail label="Private mobile" value={selected.mobilePrivate} /><Detail label="Sign-in provider" value={selected.authProvider ?? "Legacy"} /><Detail label="Position" value={selected.position} /><Detail label="Email status" value={selected.emailVerified ? "Verified" : "Not verified"} /><Detail label="Mosque" value={selected.mosqueName} /><Detail label="Official contact" value={selected.mosqueOfficialPhone ?? "Not provided"} /><div className="sm:col-span-2"><Detail label="Mosque address" value={selected.mosqueAddress} /></div></dl><label className="mt-5 block"><span className="label">Decision note / evidence request</span><textarea value={reason} onChange={(e) => setReason(e.target.value)} className="field min-h-24" placeholder="Record the independent check, or explain what additional confirmation is required. Do not enter sensitive documents." /></label><div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end"><button onClick={() => decide(selected, "rejected")} className="secondary-button !text-rose-600">Reject</button><button onClick={() => decide(selected, "evidence-requested")} className="secondary-button">Request evidence</button><button onClick={() => decide(selected, "approved")} className="primary-button"><UserCheck size={16} />Approve verified Zimmedar</button></div><p className="mt-4 text-[10px] leading-4 text-slate-400">Approval creates a unique Mosque ID and server-issued restricted claims in the production Cloud Function. Credentials are issued only by the deployed production Cloud Function.</p></Modal>}
  </>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>; }
export function StatusBadge({ status }: { status: string }) { const styles: Record<string, string> = { pending: "bg-amber-100 text-amber-800", approved: "bg-emerald-100 text-emerald-800", active: "bg-emerald-100 text-emerald-800", rejected: "bg-rose-100 text-rose-700", suspended: "bg-orange-100 text-orange-700", revoked: "bg-rose-100 text-rose-700", "evidence-requested": "bg-blue-100 text-blue-700", published: "bg-emerald-100 text-emerald-800", draft: "bg-slate-100 text-slate-600", sent: "bg-emerald-100 text-emerald-800", failed: "bg-rose-100 text-rose-700", archived: "bg-slate-100 text-slate-500" }; return <span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold capitalize", styles[status] ?? "bg-slate-100 text-slate-600")}>{status.replaceAll("-", " ")}</span>; }
