"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "@/lib/preferences";

export function VisitorGreeting() {
  const { preferences, ready } = usePreferences();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const name = preferences.optionalName?.trim();
  return <>{mounted && ready && name ? `Welcome, ${name}` : "Assalamu alaikum · Moradabad’s connected mosque network"}</>;
}
