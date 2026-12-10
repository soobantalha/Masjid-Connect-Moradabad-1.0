"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, LayoutDashboard } from "lucide-react";
import {
  MANAGER_IDENTITY_EVENT,
  readManagerIdentity,
  type ManagerIdentity,
} from "@/lib/manager-identity";

/** Shows the signed-in manager's name on their own public mosque page. */
export function ManagerIdentityNote({ mosqueId }: { mosqueId: string }) {
  const [manager, setManager] = useState<ManagerIdentity | null>(null);
  useEffect(() => {
    const sync = () => {
      const current = readManagerIdentity();
      setManager(current?.mosqueId === mosqueId ? current : null);
    };
    sync();
    window.addEventListener(MANAGER_IDENTITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(MANAGER_IDENTITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [mosqueId]);

  if (!manager) return null;
  return <div className="mt-5 flex flex-col gap-3 rounded-[22px] border border-champagne/35 bg-champagne/10 p-4 sm:flex-row sm:items-center sm:justify-between">
    <p className="flex items-center gap-2 text-sm font-semibold"><BadgeCheck size={17} className="shrink-0 text-emerald-700 dark:text-champagne" />Signed in as {manager.displayName} · Mosque Manager for this mosque</p>
    <Link href="/manager/dashboard" className="secondary-button !min-h-9 shrink-0 !px-4 !text-[11px]"><LayoutDashboard size={13} />Open dashboard</Link>
  </div>;
}
