import { redirect } from "next/navigation";
import { getFirebaseAdminAuth } from "@/lib/firebase-admin";
import { isFirebaseConfigured } from "@/lib/env";
import { requireAdminAccess } from "@/lib/privileged-auth";
import { AdminSessionProvider } from "./admin-session-provider";
import SuperAdminDashboard from "./admin-dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const auth = getFirebaseAdminAuth();
  if (!isFirebaseConfigured || !auth) {
    return <main className="flex min-h-screen items-center justify-center bg-[#071915] p-6 text-white"><div className="max-w-lg rounded-3xl border border-champagne/20 bg-white/5 p-8"><h1 className="font-display text-2xl font-bold">Server admin verification is not configured</h1><p className="mt-3 text-sm leading-7 text-white/60">Add <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> to the server environment and redeploy. Administrator access is blocked rather than falling back to an insecure client-only check.</p></div></main>;
  }

  try {
    const identity = await requireAdminAccess();
    return <AdminSessionProvider admin={{
      uid: identity.uid,
      email: identity.email,
      displayName: identity.displayName,
      role: identity.role,
      permissions: identity.permissions,
      isSuperAdmin: identity.isSuperAdmin,
    }}><SuperAdminDashboard /></AdminSessionProvider>;
  } catch {
    redirect("/admin/login?denied=1");
  }
}
