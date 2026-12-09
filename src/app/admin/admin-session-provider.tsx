"use client";

import type { ReactNode } from "react";
import { AdminContext } from "./admin-context";

export function AdminSessionProvider({ admin, children }: { admin: { uid: string; email: string } | null; children: ReactNode }) {
  return <AdminContext.Provider value={admin}>{children}</AdminContext.Provider>;
}
