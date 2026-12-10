"use client";

import { useEffect } from "react";
import { httpsCallable } from "firebase/functions";
import { functions, isFirebaseConfigured } from "@/lib/firebase";

export function VisitorAnalytics() {
  useEffect(() => {
    // Cloud Functions may not be deployed yet. Avoid noisy failed callable
    // requests unless analytics has explicitly been enabled for this release.
    if (process.env.NEXT_PUBLIC_ENABLE_VISITOR_ANALYTICS !== "true") return;
    if (!isFirebaseConfigured || !functions) return;
    const sessionKey = "mcm-page-view-recorded";
    if (sessionStorage.getItem(sessionKey)) return;
    let installationId = localStorage.getItem("mcm-installation-id");
    if (!installationId) { installationId = crypto.randomUUID(); localStorage.setItem("mcm-installation-id", installationId); }
    const record = httpsCallable(functions, "recordVisitorEvent");
    record({ eventName: "page_view", path: location.pathname, installationId, date: new Date().toISOString().slice(0, 10) }).then(() => sessionStorage.setItem(sessionKey, "1")).catch(() => undefined);
  }, []);
  return null;
}
