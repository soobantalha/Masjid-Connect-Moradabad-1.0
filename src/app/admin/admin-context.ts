"use client";

import { createContext, useContext } from "react";
import type { AdminPermission, AdminRole } from "@/lib/admin-permissions";

export interface AdminSessionUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermission[];
  isSuperAdmin: boolean;
}

const AdminContext = createContext<AdminSessionUser | null>(null);
export const useAdmin = () => useContext(AdminContext);
export { AdminContext };
