"use client";

import { createContext, useContext } from "react";

export interface ZimmedarProfile { uid: string; displayName: string; mosqueId: string; status: string; role: string }
export const ZimmedarContext = createContext<ZimmedarProfile | null>(null);
export const useZimmedar = () => useContext(ZimmedarContext);
