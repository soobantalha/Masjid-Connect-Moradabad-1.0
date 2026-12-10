"use client";

import { BadgeCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { MANAGER_IDENTITY_EVENT, readManagerIdentity } from "@/lib/manager-identity";

export function ManagerIdentityNote({ mosqueId }: { mosqueId: string }) {
  const [name, setName] = useState("");
  useEffect(() => {
    const sync = () => {
      const identity = readManagerIdentity();
      setName(identity?.mosqueId === mosqueId ? identity.displayName : "");
    };
    sync();
    window.addEventListener(MANAGER_IDENTITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(MANAGER_IDENTITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [mosqueId]);
  if (!name) return null;
  return <div className="mt-4 flex items-center gap-3 rounded-[18px] border border-emerald-700/15 bg-emerald-50 px-4 py-3.5 text-[14px] font-semibold text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-100"><BadgeCheck size={19} />Signed in as Mosque Manager: {name}</div>;
}
