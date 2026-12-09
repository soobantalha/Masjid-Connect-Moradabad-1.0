"use client";

import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { ZimmedarContext, type ZimmedarProfile } from "./context";

export function ZimmedarDashboardGuard({ children, initialProfile }: { children: React.ReactNode; initialProfile: ZimmedarProfile | null }) {
  const router = useRouter();
  const [profile, setProfile] = useState<ZimmedarProfile | null>(initialProfile);
  const [loading, setLoading] = useState(isFirebaseConfigured && !initialProfile);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) { setLoading(false); return; }
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setProfile(null);
        await fetch("/api/zimmedar/session", { method: "DELETE" }).catch(() => undefined);
        router.replace("/zimmedar/login");
        return;
      }
      try {
        const snap = await getDoc(doc(db!, "users", user.uid));
        const data = snap.data();
        const token = await user.getIdTokenResult(true);
        if (
          !user.emailVerified ||
          !snap.exists ||
          data?.status !== "active" ||
          data?.role !== "zimmedar" ||
          data?.emailVerified !== true ||
          !data?.mosqueId ||
          token.claims.role !== "zimmedar" ||
          token.claims.mosqueId !== data.mosqueId
        ) {
          setProfile(null);
          router.replace("/zimmedar/login?denied=1");
          return;
        }
        setProfile({ uid: user.uid, displayName: data.displayName, mosqueId: data.mosqueId, status: data.status, role: data.role });
      } catch {
        setProfile(null);
        router.replace("/zimmedar/login?denied=1");
      }
      setLoading(false);
    });
  }, [router]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-[#071915]"><LoaderCircle className="animate-spin text-emerald-800" /></div>;
  if (isFirebaseConfigured && !profile) return null;
  return <ZimmedarContext.Provider value={profile}>{children}</ZimmedarContext.Provider>;
}
