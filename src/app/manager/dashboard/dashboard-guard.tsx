"use client";

import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { ZimmedarContext, type ZimmedarProfile } from "./context";
import { forgetManagerIdentity, rememberManagerIdentity } from "@/lib/manager-identity";

export function ZimmedarDashboardGuard({ children, initialProfile }: { children: React.ReactNode; initialProfile: ZimmedarProfile | null }) {
  const router = useRouter();
  const [profile, setProfile] = useState<ZimmedarProfile | null>(initialProfile);
  const [loading, setLoading] = useState(isFirebaseConfigured && !initialProfile);

  useEffect(() => {
    if (initialProfile) rememberManagerIdentity(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) { setLoading(false); return; }
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setProfile(null);
        forgetManagerIdentity();
        await fetch("/api/manager/session", { method: "DELETE" }).catch(() => undefined);
        router.replace("/manager/login");
        return;
      }
      try {
        // Refresh the HttpOnly server session from the current Firebase user.
        // The server re-checks verified email, custom claims and the active
        // private profile, so this no longer depends on browser Firestore rules.
        const idToken = await user.getIdToken();
        const response = await fetch("/api/manager/session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Mosque Manager access denied");
        const nextProfile = result.profile as ZimmedarProfile;
        rememberManagerIdentity(nextProfile);
        setProfile(nextProfile);
      } catch {
        forgetManagerIdentity();
        setProfile(null);
        router.replace("/manager/login?denied=1");
      }
      setLoading(false);
    });
  }, [router]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-[#071915]"><LoaderCircle className="animate-spin text-emerald-800" /></div>;
  if (isFirebaseConfigured && !profile) return null;
  return <ZimmedarContext.Provider value={profile}>{children}</ZimmedarContext.Provider>;
}
