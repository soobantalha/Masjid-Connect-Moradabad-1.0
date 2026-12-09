"use client";

import { useEffect } from "react";
import type { DailyPrayers } from "@/lib/types";

const DB_NAME = "mcm-offline-v1";
const STORE = "timetables";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "mosqueId" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function cacheTimetable(mosqueId: string, timings: DailyPrayers, source: string, date: string) {
  if (!("indexedDB" in window)) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ mosqueId, timings, source, date, cachedAt: new Date().toISOString() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function TimetableCache({ mosqueId, timings, source, date }: { mosqueId: string; timings: DailyPrayers; source: string; date: string }) {
  useEffect(() => { cacheTimetable(mosqueId, timings, source, date).catch(() => undefined); }, [mosqueId, timings, source, date]);
  return null;
}
