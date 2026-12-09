import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getFirebaseAdminAuth, getFirebaseAdminDb, ZIMMEDAR_SESSION_COOKIE } from "@/lib/firebase-admin";
import { ZimmedarDashboardGuard } from "./dashboard-guard";
import type { ZimmedarProfile } from "./context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const firebaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
  process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
  process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
);

export default async function ZimmedarDashboardLayout({ children }: { children: ReactNode }) {
  const explicitDemoPreview = !firebaseConfigured && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === "true";
  if (explicitDemoPreview) return <ZimmedarDashboardGuard initialProfile={null}>{children}</ZimmedarDashboardGuard>;

  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!firebaseConfigured || !auth || !db) {
    return <main className="flex min-h-screen items-center justify-center bg-[#071915] p-6 text-white"><div className="max-w-lg rounded-3xl border border-champagne/20 bg-white/5 p-8"><h1 className="font-display text-2xl font-bold">Server Zimmedar verification is not configured</h1><p className="mt-3 text-sm leading-7 text-white/60">Add <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> to the server environment and redeploy. Protected Zimmedar access is blocked rather than relying on a client-only role check.</p></div></main>;
  }

  const session = (await cookies()).get(ZIMMEDAR_SESSION_COOKIE)?.value;
  if (!session) redirect("/zimmedar/login");

  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    const profileSnap = await db.collection("users").doc(user.uid).get();
    const profile = profileSnap.data();
    const claims = user.customClaims ?? {};
    const mosqueId = claims.mosqueId;

    if (
      user.disabled ||
      !user.emailVerified ||
      claims.role !== "zimmedar" ||
      typeof mosqueId !== "string" ||
      !profileSnap.exists ||
      profile?.status !== "active" ||
      profile?.role !== "zimmedar" ||
      profile?.emailVerified !== true ||
      profile?.mosqueId !== mosqueId
    ) {
      redirect("/zimmedar/login?denied=1");
    }

    const initialProfile: ZimmedarProfile = {
      uid: user.uid,
      displayName: profile.displayName || user.displayName || "Zimmedar",
      mosqueId,
      status: "active",
      role: "zimmedar",
    };
    return <ZimmedarDashboardGuard initialProfile={initialProfile}>{children}</ZimmedarDashboardGuard>;
  } catch {
    redirect("/zimmedar/login?denied=1");
  }
}
