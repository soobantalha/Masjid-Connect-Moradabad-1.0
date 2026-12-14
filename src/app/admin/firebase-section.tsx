"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity, AlertCircle, CheckCircle2, Cloud, Database, File, HardDrive,
  Info, KeyRound, LoaderCircle, MonitorCheck, RefreshCw, ShieldCheck, Trash2,
} from "lucide-react";
import { PageTitle } from "./management-sections";
import type { SectionProps } from "./management-sections";
import { adminDeviceId } from "@/lib/admin-device-client";
import { cn } from "@/lib/utils";

interface FirebaseReport {
  checkedAt: string;
  publicConfig: { configured: boolean; missing: string[]; projectId: string | null; reachable: boolean | null; error: string | null };
  admin: { configured: boolean; projectId: string | null; credentialSource: string; error: string | null; projectMismatch: boolean };
  firestore: {
    connected: boolean;
    latencyMs: number | null;
    error: string | null;
    documentCounts: Record<string, number | null>;
    totalKnownDocuments: number;
  };
  storage: {
    configured: boolean;
    bucket: string | null;
    connected: boolean;
    error: string | null;
    scannedFiles: number;
    truncated: boolean;
    totalBytes: number;
    reclaimableBytes: number;
    prefixes: { prefix: string; files: number; bytes: number }[];
    files: { path: string; bytes: number; updatedAt: string | null; contentType: string; temporary: boolean }[];
  };
}

interface TrustedDevice {
  id: string;
  email: string;
  status: string;
  trustedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string | null;
  current: boolean;
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function shortDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function HealthCard({ icon: Icon, label, ok, value, note }: {
  icon: typeof Database;
  label: string;
  ok: boolean;
  value: string;
  note: string;
}) {
  return <div className="solid-card rounded-[24px] p-5">
    <div className="flex items-start justify-between gap-3">
      <Icon size={19} className={ok ? "text-emerald-700 dark:text-champagne" : "text-rose-600"} />
      <span className={cn("rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider", ok ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300" : "bg-rose-100 text-rose-800 dark:bg-rose-400/10 dark:text-rose-300")}>{ok ? "Connected" : "Attention"}</span>
    </div>
    <p className="mt-4 text-[10px] font-medium text-slate-500">{label}</p>
    <p className="mt-1 break-words font-display text-xl font-bold">{value}</p>
    <p className="mt-1 break-words text-[10px] leading-4 text-slate-400">{note}</p>
  </div>;
}

export function FirebaseSection({ notify }: SectionProps) {
  const [report, setReport] = useState<FirebaseReport | null>(null);
  const [devices, setDevices] = useState<TrustedDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState("");
  const [deleteTarget, setDeleteTarget] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadDevices = useCallback(async () => {
    try {
      const response = await fetch(`/api/admin/devices?deviceId=${encodeURIComponent(adminDeviceId())}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Trusted devices could not be loaded.");
      setDevices(Array.isArray(result.devices) ? result.devices : []);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Trusted devices could not be loaded.");
    }
  }, [notify]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/firebase/status", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Firebase health could not be checked.");
      setReport(result as FirebaseReport);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Firebase health could not be checked.");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
    void loadDevices();
  }, [load, loadDevices]);

  async function refreshPublicData() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/firebase/refresh", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Public data could not be refreshed.");
      notify(`Public website cache refreshed. ${result.mosques ?? 0} verified mosque records are now available.`);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Public data could not be refreshed.");
    } finally {
      setRefreshing(false);
    }
  }

  async function revokeDevice(id: string) {
    setDeviceBusy(id);
    try {
      const response = await fetch("/api/admin/devices", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The device could not be revoked.");
      notify("Device trust revoked. Its next Super Admin login will require email verification.");
      await loadDevices();
    } catch (error) {
      notify(error instanceof Error ? error.message : "The device could not be revoked.");
    } finally {
      setDeviceBusy("");
    }
  }

  async function deleteFile() {
    if (!deleteTarget || confirmation !== deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/admin/firebase/storage", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: deleteTarget, confirmation }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The Storage file could not be deleted.");
      notify(`${deleteTarget} deleted. ${formatBytes(Number(result.bytes ?? 0))} released.${result.auditRecorded === false ? " Audit logging could not be written." : ""}`);
      setDeleteTarget("");
      setConfirmation("");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "The Storage file could not be deleted.");
    } finally {
      setDeleting(false);
    }
  }

  const storage = report?.storage;
  const firestore = report?.firestore;
  return <>
    <PageTitle
      eyebrow="Owner infrastructure"
      title="Firebase health & storage"
      description="Live server-side Firebase connection checks, Firestore document totals, Storage usage, safe cleanup, cache refresh and trusted admin devices. No credentials are shown here."
      action={<button onClick={() => void load()} disabled={loading} className="secondary-button">{loading ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}Run checks</button>}
    />

    {!report && loading && <div className="solid-card flex items-center gap-3 rounded-[24px] p-6 text-sm text-slate-500"><LoaderCircle size={18} className="animate-spin" />Checking Firebase Admin, Firestore and Storage…</div>}

    {report && <>
      <div className="mb-5 flex flex-col gap-3 rounded-[24px] border border-champagne/30 bg-champagne/[.08] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3"><RefreshCw size={17} className="mt-0.5 shrink-0 text-emerald-800 dark:text-champagne" /><div><p className="text-xs font-bold">Website data not appearing?</p><p className="mt-1 text-[11px] leading-5 text-slate-500">After correcting Firebase settings, refresh the public cache. This re-reads mosques and invalidates stale public pages.</p></div></div>
        <button onClick={() => void refreshPublicData()} disabled={refreshing} className="primary-button shrink-0">{refreshing ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}Refresh public data</button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <HealthCard icon={Cloud} label="Browser Firebase config" ok={report.publicConfig.configured && report.publicConfig.reachable !== false} value={report.publicConfig.reachable === false ? "Unreachable" : report.publicConfig.configured ? "Configured" : "Missing values"} note={report.publicConfig.error ?? (report.publicConfig.missing.length ? report.publicConfig.missing.join(", ") : `Project ${report.publicConfig.projectId ?? "not set"}`)} />
        <HealthCard icon={KeyRound} label="Firebase Admin credential" ok={report.admin.configured && !report.admin.projectMismatch} value={report.admin.projectMismatch ? "Project mismatch" : report.admin.configured ? "Connected" : "Not connected"} note={report.admin.error ?? `Project ${report.admin.projectId ?? "unknown"} · ${report.admin.credentialSource.replaceAll("_", " ")}`} />
        <HealthCard icon={Database} label="Firestore" ok={Boolean(firestore?.connected)} value={firestore?.connected ? `${firestore.totalKnownDocuments} documents` : "Disconnected"} note={firestore?.error ?? `${firestore?.latencyMs ?? 0} ms read latency · known collections`} />
        <HealthCard icon={HardDrive} label="Cloud Storage" ok={Boolean(storage?.connected)} value={storage?.connected ? formatBytes(storage.totalBytes) : "Unavailable"} note={storage?.error ?? `${storage?.scannedFiles ?? 0} files scanned${storage?.truncated ? " · partial scan" : ""}`} />
      </div>

      {(!report.publicConfig.configured || report.publicConfig.reachable === false || !report.admin.configured || report.admin.projectMismatch || !firestore?.connected) && <div className="mt-5 rounded-[24px] border border-rose-500/25 bg-rose-50 p-5 text-rose-950 dark:bg-rose-400/10 dark:text-rose-100">
        <div className="flex gap-3"><AlertCircle size={18} className="mt-0.5 shrink-0" /><div><p className="text-sm font-bold">Firebase connection needs correction</p><p className="mt-2 text-xs leading-6">In Vercel, open <b>Project → Settings → Environment Variables</b>, add the missing values shown above, then <b>Redeploy</b>. The server supports either <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> or <code>FIREBASE_CLIENT_EMAIL</code> + <code>FIREBASE_PRIVATE_KEY</code>, together with the correct Firebase project ID. The public web project and Admin target project must match.</p></div></div>
      </div>}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
        <section className="solid-card rounded-[26px] p-6">
          <div className="flex items-center gap-2"><Database size={18} className="text-emerald-700 dark:text-champagne" /><h2 className="font-display text-lg font-bold">Firestore data</h2></div>
          <p className="mt-2 text-xs leading-5 text-slate-500">Document counts are read live from known collections. Billed Firestore storage size is only available in Google Cloud/Firebase Console.</p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Object.entries(firestore?.documentCounts ?? {}).map(([name, count]) => <div key={name} className="rounded-xl border p-3"><p className="truncate font-mono text-[9px] text-slate-400">{name}</p><p className="mt-1 font-display text-xl font-bold">{count ?? "—"}</p></div>)}
          </div>
        </section>

        <section className="solid-card rounded-[26px] p-6">
          <div className="flex items-center gap-2"><HardDrive size={18} className="text-emerald-700 dark:text-champagne" /><h2 className="font-display text-lg font-bold">Storage breakdown</h2></div>
          <p className="mt-2 break-all text-xs leading-5 text-slate-500">Bucket: <b>{storage?.bucket ?? "Not configured"}</b></p>
          <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl border p-3"><p className="text-[9px] text-slate-400">Scanned size</p><p className="mt-1 font-display text-xl font-bold">{formatBytes(storage?.totalBytes ?? 0)}</p></div><div className="rounded-xl border p-3"><p className="text-[9px] text-slate-400">Temporary cleanup</p><p className="mt-1 font-display text-xl font-bold">{formatBytes(storage?.reclaimableBytes ?? 0)}</p></div></div>
          <div className="mt-4 space-y-2">{(storage?.prefixes ?? []).map((row) => <div key={row.prefix} className="flex items-center justify-between gap-3 rounded-xl bg-emerald-950/[.03] px-3 py-2 text-[10px] dark:bg-white/[.04]"><span className="truncate font-mono">{row.prefix}</span><span className="shrink-0 text-slate-400">{row.files} files · {formatBytes(row.bytes)}</span></div>)}</div>
          {storage?.truncated && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[10px] leading-4 text-amber-900">Only the first {storage.scannedFiles} objects were scanned. Use Google Cloud Storage for a complete bucket-wide report.</p>}
        </section>
      </div>

      <section className="solid-card mt-6 overflow-hidden rounded-[26px]">
        <div className="border-b p-5"><div className="flex items-center gap-2"><File size={17} className="text-champagne-dark" /><h2 className="font-display text-lg font-bold">Largest and temporary files</h2></div><p className="mt-2 text-xs leading-5 text-slate-500">Delete only files you recognise. Temporary candidates are objects under tmp/, temp/, cache/, logs/, exports/ or generated/ that are older than 30 days. Each deletion requires the exact path.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px]"><thead><tr className="bg-emerald-950/[.025] dark:bg-white/[.025]">{["File", "Size", "Updated", "Type", "Action"].map((heading) => <th key={heading} className="table-cell !py-3 text-left text-[9px] uppercase tracking-wider text-slate-400">{heading}</th>)}</tr></thead><tbody>
          {(storage?.files ?? []).map((file) => <tr key={file.path}><td className="table-cell max-w-md"><p className="break-all font-mono text-[10px]">{file.path}</p>{file.temporary && <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[8px] font-bold text-amber-900">Cleanup candidate</span>}</td><td className="table-cell text-xs font-bold">{formatBytes(file.bytes)}</td><td className="table-cell text-[10px] text-slate-500">{shortDate(file.updatedAt)}</td><td className="table-cell max-w-[180px] truncate text-[10px] text-slate-400">{file.contentType}</td><td className="table-cell"><button onClick={() => { setDeleteTarget(file.path); setConfirmation(""); }} className="secondary-button !min-h-9 !px-3 !py-1.5 !text-[10px]"><Trash2 size={12} />Delete</button></td></tr>)}
          {(storage?.files ?? []).length === 0 && <tr><td colSpan={5} className="table-cell py-8 text-center text-xs text-slate-400">No files were returned by this scan.</td></tr>}
        </tbody></table></div>
      </section>

      <section className="solid-card mt-6 overflow-hidden rounded-[26px]">
        <div className="border-b p-5"><div className="flex items-center gap-2"><ShieldCheck size={17} className="text-emerald-700 dark:text-champagne" /><h2 className="font-display text-lg font-bold">Trusted Super Admin devices</h2></div><p className="mt-2 text-xs leading-5 text-slate-500">Email verification is requested only on the first login from a new browser/device. Clearing browser storage creates a new device ID and triggers email verification again. Revoke a lost or shared device here.</p></div>
        <div className="divide-y">{devices.map((device) => <div key={device.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-bold">{device.email || "Super Admin"}</p>{device.current && <span className="pill !text-[8px]">This device</span>}<span className={cn("rounded-full px-2 py-0.5 text-[8px] font-bold uppercase", device.status === "trusted" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")}>{device.status}</span></div><p className="mt-1 text-[10px] text-slate-400">Trusted {shortDate(device.trustedAt)} · Last used {shortDate(device.lastSeenAt)}</p></div>{device.status === "trusted" && <button onClick={() => void revokeDevice(device.id)} disabled={deviceBusy === device.id} className="secondary-button !min-h-9 shrink-0 !px-3 !py-1.5 !text-[10px]">{deviceBusy === device.id ? <LoaderCircle size={12} className="animate-spin" /> : <Trash2 size={12} />}Revoke trust</button>}</div>)}{devices.length === 0 && <p className="p-6 text-center text-xs text-slate-400">No trusted-device records yet. The first verified browser will appear here.</p>}</div>
      </section>

      <p className="mt-5 flex items-start gap-2 text-[10px] leading-5 text-slate-400"><Info size={13} className="mt-0.5 shrink-0" />Last checked {shortDate(report.checkedAt)}. Storage size is the sum of the scanned objects, not a Firebase invoice. Firestore document counts do not include every possible internal collection.</p>
    </>}

    {deleteTarget && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-emerald-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="delete-file-title">
      <div className="w-full max-w-lg rounded-[28px] border bg-white p-6 shadow-2xl dark:bg-[#0b241e]"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-700"><Trash2 size={19} /></span><div><p className="eyebrow text-rose-600">Permanent deletion</p><h2 id="delete-file-title" className="font-display text-xl font-bold">Delete this Storage file?</h2></div></div><p className="mt-4 break-all rounded-xl bg-emerald-950/[.04] p-3 font-mono text-[11px] dark:bg-white/[.05]">{deleteTarget}</p><p className="mt-3 text-xs leading-5 text-slate-500">This cannot be undone. Type the exact path above to confirm.</p><input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="field mt-3 font-mono !text-xs" autoComplete="off" spellCheck={false} placeholder="Exact file path" /><div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button onClick={() => { setDeleteTarget(""); setConfirmation(""); }} className="secondary-button">Cancel</button><button onClick={() => void deleteFile()} disabled={deleting || confirmation !== deleteTarget} className="primary-button !bg-rose-700 !text-white">{deleting ? <LoaderCircle size={15} className="animate-spin" /> : <Trash2 size={15} />}Delete permanently</button></div></div>
    </div>}
  </>;
}
