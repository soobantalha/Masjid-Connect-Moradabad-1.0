import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_SESSION_COOKIE, getFirebaseAdminAuth } from "@/lib/firebase-admin";
import { AdminSessionProvider } from "./admin-session-provider";
import SuperAdminDashboard from "./admin-dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const firebaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
  process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
  process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
);

export default async function AdminPage() {
  const explicitDemoPreview = !firebaseConfigured && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === "true";
  if (explicitDemoPreview) {
    return <AdminSessionProvider admin={null}><SuperAdminDashboard /></AdminSessionProvider>;
  }

  const auth = getFirebaseAdminAuth();
  if (!firebaseConfigured || !auth) {
    return <main className="flex min-h-screen items-center justify-center bg-[#071915] p-6 text-white"><div className="max-w-lg rounded-3xl border border-champagne/20 bg-white/5 p-8"><h1 className="font-display text-2xl font-bold">Server admin verification is not configured</h1><p className="mt-3 text-sm leading-7 text-white/60">Add <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> to the server environment and redeploy. Administrator access is blocked rather than falling back to an insecure client-only check.</p></div></main>;
  }

  const session = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!session) redirect("/admin/login");

  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified || user.customClaims?.role !== "superAdmin") redirect("/admin/login?denied=1");
    return <AdminSessionProvider admin={{ uid: user.uid, email: user.email ?? "" }}><SuperAdminDashboard /></AdminSessionProvider>;
  } catch {
    redirect("/admin/login?denied=1");
  }
}
