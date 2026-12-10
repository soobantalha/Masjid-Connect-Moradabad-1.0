"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "@/lib/preferences";
import { MANAGER_IDENTITY_EVENT, readManagerIdentity } from "@/lib/manager-identity";

export function VisitorGreeting() {
  const { preferences, ready } = usePreferences();
  const [mounted, setMounted] = useState(false);
  const [managerName, setManagerName] = useState("");
  useEffect(() => {
    setMounted(true);
    const sync = () => setManagerName(readManagerIdentity()?.displayName ?? "");
    sync();
    window.addEventListener(MANAGER_IDENTITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(MANAGER_IDENTITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const name = managerName || preferences.optionalName?.trim();
  return <>{mounted && ready && name ? `Welcome, ${name}` : "Assalamu alaikum · Moradabad’s connected mosque network"}</>;
}
