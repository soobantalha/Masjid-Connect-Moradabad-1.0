"use client";

import type { ReactNode } from "react";
import { AdminContext, type AdminSessionUser } from "./admin-context";

export function AdminSessionProvider({ admin, children }: { admin: AdminSessionUser; children: ReactNode }) {
  return <AdminContext.Provider value={admin}>{children}</AdminContext.Provider>;
}
