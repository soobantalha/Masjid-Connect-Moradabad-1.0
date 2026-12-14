"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Check, ChevronRight, CircleAlert, Clock3, FileClock, Mail, Phone, RefreshCw, ShieldAlert, ShieldCheck, UserCheck, UserCog, UserMinus, X } from "lucide-react";
import type { ZimmedarRequest } from "@/lib/types";
import type { SectionProps } from "./management-sections";
import { Input, Modal, PageTitle } from "./management-sections";
import { cn } from "@/lib/utils";
import { useAdmin } from "./admin-context";

type Request = ZimmedarRequest & { locality?: string; ownerUid?: string; mosqueId?: string | null; reviewedBy?: string; reviewedByName?: string; reviewedByEmail?: string; reviewedAt?: string };
type ThreadMessage = {
  id: string;
  body: string;
  senderRole: "superAdmin" | "zimmedar";
  senderName?: string | null;
  senderEmail?: string | null;
  createdAt: string | null;
};

function safeDate(value: string | null | undefined, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-IN", options).format(date) : "Not recorded";
}

function actorLabel(message: ThreadMessage) {
  if (message.senderRole === "zimmedar") return "Applicant";
  return message.senderName ? `${message.senderName} · Admin team` : "Super Admin";
}

export function ZimmedarsSection({ state, setState, notify, audit, call }: SectionProps) {
  const admin = useAdmin();
  const [selected, setSelected] = useState<Request | null>(null);
  const [reason, setReason] = useState("");
  const [filter, setFilter] = useState("all");
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [reply, setReply] = useState("");
  const [threadBusy, setThreadBusy] = useState(false);
  const [threadError, setThreadError] = useState("");
  const requests = state.requests.filter((request) => filter === "all" || request.status === filter);
  const selectedId = selected?.id;

  useEffect(() => {
    let active = true;
    if (!selectedId) { setMessages([]); setReply(""); setThreadError(""); return; }
    setThreadBusy(true);
    setThreadError("");
    call("getReviewThread", { requestId: selectedId })
      .then((result) => {
        if (!active) return;
        const thread = result as { messages?: ThreadMessage[] };
        setMessages(Array.isArray(thread?.messages) ? thread.messages : []);
      })
      .catch((error) => { if (active) setThreadError(error instanceof Error ? error.message : "Could not load the conversation."); })
      .finally(() => { if (active) setThreadBusy(false); });
    return () => { active = false; };
    // The selected request is the only input that should reload the thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  async function sendThreadMessage() {
    if (!selectedId || !reply.trim()) return;
    setThreadBusy(true);
    setThreadError("");
    try {
      await call("sendReviewMessage", { requestId: selectedId, message: reply.trim() });
      setReply("");
      const result = await call("getReviewThread", { requestId: selectedId });
      const thread = result as { messages?: ThreadMessage[] };
      setMessages(Array.isArray(thread?.messages) ? thread.messages : []);
      notify("Message saved for the applicant.");
    } catch (error) {
      setThreadError(error instanceof Error ? error.message : "The message could not be sent.");
    } finally {
      setThreadBusy(false);
    }
  }
  async function decide(request: Request, decision: "approved" | "rejected" | "evidence-requested") {
    try {
      const result = await call("reviewZimmedar", { requestId: request.id, decision, reason });
      if (!result) throw new Error("Administrator actions are unavailable.");
      const serverMosqueId = typeof result === "object" && "mosqueId" in result && typeof result.mosqueId === "string" ? result.mosqueId : null;
      setState((current) => ({
        ...current,
        requests: current.requests.map((item) => item.id === request.id ? { ...item, status: decision, mosqueId: serverMosqueId ?? item.mosqueId } : item),
        mosques: decision === "approved" && serverMosqueId ? [{ id: serverMosqueId, name: request.mosqueName, address: request.mosqueAddress, locality: request.locality ?? "Moradabad", city: "Moradabad", state: "Uttar Pradesh", phone: request.mosqueOfficialPhone, publicContactName: request.publicContactName, publicContactPhone: request.publicContactPhone, googleMapsUrl: request.googleMapsUrl, latitude: request.latitude, longitude: request.longitude, imamName: request.imamName, mutawalliName: request.mutawalliName, maktabAvailable: request.maktabAvailable, maktabDetails: request.maktabDetails, janazahAvailable: request.janazahAvailable, charpaiAvailable: request.charpaiAvailable, charpaiCount: request.charpaiCount, facilities: request.facilities, verified: true, active: true, zimmedarId: request.ownerUid, updatedAt: new Date().toISOString() }, ...current.mosques] : current.mosques,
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
  return <><PageTitle eyebrow={admin?.isSuperAdmin ? "Critical security module" : "Delegated verification"} title="Mosque Manager verification" description={admin?.isSuperAdmin ? "Email/Google verifies account identity only. Independently contact the mosque committee and confirm the applicant’s authority before approval. Delegated verifiers can review with their assigned permissions." : `Signed in as ${admin?.displayName ?? "team verifier"}. Your verification decisions are attributed to your admin account and recorded in the audit trail.`} />
    <div className="mb-5 flex flex-wrap gap-2">{["all", "pending", "evidence-requested", "approved", "rejected", "suspended", "revoked"].map((item) => <button key={item} onClick={() => setFilter(item)} className={cn("rounded-full border px-4 py-2 text-[10px] font-bold capitalize", filter === item ? "border-emerald-950 bg-emerald-950 text-white" : "bg-white/60 text-slate-500 dark:bg-white/5")}>{item.replace("-", " ")} {item === "pending" && `(${state.requests.filter((r) => r.status === "pending").length})`}</button>)}</div>
    <div className="grid gap-4">{requests.map((request) => <article key={request.id} className="solid-card rounded-[24px] p-5"><div className="flex flex-col gap-5 lg:flex-row lg:items-center"><div className="flex min-w-0 flex-1 items-start gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-950 text-sm font-bold text-champagne">{request.fullName.split(" ").map((n) => n[0]).slice(0, 2).join("")}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-display font-bold">{request.fullName}</h3><StatusBadge status={request.status} />{request.emailVerified && <span className="pill !text-[9px] text-emerald-700"><BadgeCheck size={10} />Email verified</span>}</div><p className="mt-1 text-xs text-slate-500">Submitted by {request.fullName} as {request.applicantRole ?? "authorised representative"} · {request.mosqueName}</p><p className="mt-1 text-[10px] text-slate-400">{request.email ?? "Email unavailable"} · {request.mosqueAddress}</p></div></div><div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[10px] text-slate-500 sm:grid-cols-3"><div><span className="block text-slate-400">Private mobile</span><span className="mt-1 flex items-center gap-1 font-semibold"><Phone size={10} />{request.mobilePrivate}</span></div><div><span className="block text-slate-400">Submitted</span><span className="mt-1 block font-semibold">{safeDate(request.createdAt)}</span></div><div><span className="block text-slate-400">Locality</span><span className="mt-1 block font-semibold">{request.locality ?? "Moradabad"}</span></div></div><div className="flex shrink-0 gap-2"><button className="secondary-button !min-h-10 !px-4 !text-xs" onClick={() => setSelected(request)}>Review</button>{(request.status === "approved" || request.status === "pending") && <button className="icon-button hover:!text-rose-600" onClick={() => setStatus(request, "suspended")} aria-label="Suspend account"><UserMinus size={15} /></button>}</div></div></article>)}</div>
    {requests.length === 0 && <div className="rounded-[26px] border border-dashed p-12 text-center text-sm text-slate-400">No requests in this status.</div>}
    {selected && <Modal title="Independent verification review" onClose={() => setSelected(null)}><div className="rounded-2xl border bg-amber-50 p-4 text-xs leading-5 text-amber-950"><div className="flex gap-2"><ShieldAlert size={16} className="mt-0.5 shrink-0" /><p><strong>Do not approve from the app alone.</strong> Contact the mosque committee using an independently sourced number, confirm the applicant’s role, and record your decision.</p></div></div><dl className="mt-5 grid gap-4 rounded-2xl border p-5 text-sm sm:grid-cols-2"><Detail label="Submitter" value={selected.fullName} /><Detail label="Submitter role" value={selected.applicantRole ?? "Not provided"} /><Detail label="Submitter account ID" value={selected.ownerUid ?? selected.id} /><Detail label="Private email" value={selected.email ?? "Legacy request"} /><Detail label="Private mobile" value={selected.mobilePrivate} /><Detail label="Sign-in provider" value={selected.authProvider ?? "Legacy"} /><Detail label="Position" value={selected.position} /><Detail label="Imam name" value={selected.imamName || "Not available / not provided"} /><Detail label="Mutawalli name" value={selected.mutawalliName || "Not available / not provided"} /><Detail label="Maktab" value={selected.maktabAvailable ? `Available${selected.maktabDetails ? ` · ${selected.maktabDetails}` : ""}` : "Not available / not provided"} /><Detail label="Janazah facility" value={selected.janazahAvailable ? "Available" : "Not available / not provided"} /><Detail label="Charpai" value={selected.charpaiAvailable ? `Available${selected.charpaiCount ? ` · ${selected.charpaiCount}` : ""}` : "Not available / not provided"} /><Detail label="Facilities" value={selected.facilities?.length ? selected.facilities.join(", ") : "Not provided"} /><Detail label="Email status" value={selected.emailVerified ? "Verified" : "Not verified"} />{selected.reviewedByName && <Detail label="Last reviewed by" value={`${selected.reviewedByName}${selected.reviewedByEmail ? ` · ${selected.reviewedByEmail}` : ""}`} />}<Detail label="Mosque" value={selected.mosqueName} /><Detail label="Official contact (private)" value={selected.mosqueOfficialPhone ?? "Not provided"} /><Detail label="Official public mosque contact" value={[selected.publicContactName, selected.publicContactPhone].filter(Boolean).join(" · ") || "Not provided"} /><Detail label="Coordinates" value={selected.latitude != null && selected.longitude != null ? `${selected.latitude}, ${selected.longitude}` : "Not provided"} /><div className="sm:col-span-2"><Detail label="Mosque address" value={selected.mosqueAddress} /></div>{selected.googleMapsUrl && <div className="sm:col-span-2"><a href={selected.googleMapsUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-emerald-800 underline dark:text-champagne">Open submitted Google Maps location</a></div>}</dl>
      <div className="mt-5 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold">Review conversation</h3><span className="text-[10px] font-semibold text-slate-400">Visible to applicant</span></div>{threadError && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{threadError}</p>}<div className="mt-3 max-h-56 space-y-2 overflow-y-auto">{messages.length === 0 && !threadBusy && <p className="text-xs text-slate-400">No messages yet. Send a note or evidence request before approval.</p>}{messages.map((message) => <div key={message.id} className={cn("rounded-xl p-3 text-xs leading-5", message.senderRole === "superAdmin" ? "bg-emerald-950 text-white" : "border bg-white dark:bg-white/5")}><p className="text-[9px] font-bold uppercase tracking-wider opacity-60">{actorLabel(message)}{message.createdAt ? ` · ${safeDate(message.createdAt, { dateStyle: "medium", timeStyle: "short" })}` : ""}</p><p className="mt-1 whitespace-pre-wrap">{message.body}</p></div>)}</div>{(selected.status === "pending" || selected.status === "evidence-requested") ? <><label className="mt-3 block"><span className="label">Message to applicant</span><textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} className="field min-h-20" placeholder="Ask for clarification, an independent contact, or additional confirmation." /></label><button type="button" onClick={sendThreadMessage} disabled={threadBusy || !reply.trim()} className="secondary-button mt-3 !min-h-9 !px-4 !text-xs">{threadBusy ? "Please wait…" : "Send message"}</button></> : <p className="mt-3 rounded-xl border bg-white/60 p-3 text-xs leading-5 text-slate-500 dark:bg-white/[.025]">Pre-approval messaging is closed for this final decision. The conversation remains available for audit.</p>}</div>
      <label className="mt-5 block"><span className="label">Decision note / evidence request</span><textarea value={reason} onChange={(e) => setReason(e.target.value)} className="field min-h-24" placeholder="Record the independent check, or explain what additional confirmation is required. Do not enter sensitive documents." /><span className="mt-1 block text-[10px] text-slate-400">This note is shown to the applicant with the decision and saved in the conversation.</span></label><div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end"><button onClick={() => decide(selected, "rejected")} className="secondary-button !text-rose-600">Reject</button><button onClick={() => decide(selected, "evidence-requested")} className="secondary-button">Request evidence</button><button onClick={() => decide(selected, "approved")} className="primary-button"><UserCheck size={16} />Approve verified manager</button></div><p className="mt-4 text-[10px] leading-4 text-slate-400">Approval creates a unique Mosque ID and server-issued restricted claims through the verified server route. Credentials are issued only after server-side review checks pass.</p></Modal>}
  </>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>; }
export function StatusBadge({ status }: { status: string }) { const styles: Record<string, string> = { pending: "bg-amber-100 text-amber-800", approved: "bg-emerald-100 text-emerald-800", active: "bg-emerald-100 text-emerald-800", rejected: "bg-rose-100 text-rose-700", suspended: "bg-orange-100 text-orange-700", revoked: "bg-rose-100 text-rose-700", "evidence-requested": "bg-blue-100 text-blue-700", published: "bg-emerald-100 text-emerald-800", draft: "bg-slate-100 text-slate-600", sent: "bg-emerald-100 text-emerald-800", failed: "bg-rose-100 text-rose-700", archived: "bg-slate-100 text-slate-500" }; return <span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold capitalize", styles[status] ?? "bg-slate-100 text-slate-600")}>{status.replaceAll("-", " ")}</span>; }
