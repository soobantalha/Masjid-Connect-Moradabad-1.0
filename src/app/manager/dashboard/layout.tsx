import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getFirebaseAdminAuth, getFirebaseAdminDb, ZIMMEDAR_SESSION_COOKIE } from "@/lib/firebase-admin";
import { isFirebaseConfigured } from "@/lib/env";
import { ZimmedarDashboardGuard } from "./dashboard-guard";
import type { ZimmedarProfile } from "./context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ZimmedarDashboardLayout({ children }: { children: ReactNode }) {
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!isFirebaseConfigured || !auth || !db) {
    return <main className="flex min-h-screen items-center justify-center bg-[#071915] p-6 text-white"><div className="max-w-lg rounded-3xl border border-champagne/20 bg-white/5 p-8"><h1 className="font-display text-2xl font-bold">Server Mosque Manager verification is not configured</h1><p className="mt-3 text-sm leading-7 text-white/60">Add <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> to the server environment and redeploy. Protected Mosque Manager access is blocked rather than relying on a client-only role check.</p></div></main>;
  }

  const session = (await cookies()).get(ZIMMEDAR_SESSION_COOKIE)?.value;
  if (!session) redirect("/manager/login");

  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    const claims = user.customClaims ?? {};
    const mosqueId = claims.mosqueId;
    if (user.disabled || !user.emailVerified || claims.role !== "zimmedar" || typeof mosqueId !== "string") {
      redirect("/manager/login?denied=1");
    }
    const [profileSnap, mosqueSnap] = await Promise.all([
      db.collection("users").doc(user.uid).get(),
      db.collection("mosques").doc(mosqueId).get(),
    ]);
    const profile = profileSnap.data();

    if (
      !profileSnap.exists ||
      profile?.status !== "active" ||
      profile?.role !== "zimmedar" ||
      profile?.emailVerified !== true ||
      profile?.mosqueId !== mosqueId ||
      !mosqueSnap.exists ||
      mosqueSnap.data()?.zimmedarId !== user.uid
    ) {
      redirect("/manager/login?denied=1");
    }

    const initialProfile: ZimmedarProfile = {
      uid: user.uid,
      displayName: profile.displayName || user.displayName || "Mosque Manager",
      mosqueId,
      status: "active",
      role: "zimmedar",
    };
    return <ZimmedarDashboardGuard initialProfile={initialProfile}>{children}</ZimmedarDashboardGuard>;
  } catch {
    redirect("/manager/login?denied=1");
  }
}
