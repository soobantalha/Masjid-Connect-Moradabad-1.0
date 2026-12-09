"use client";

import { createContext, useContext } from "react";

const AdminContext = createContext<{ uid: string; email: string } | null>(null);
export const useAdmin = () => useContext(AdminContext);
export { AdminContext };
