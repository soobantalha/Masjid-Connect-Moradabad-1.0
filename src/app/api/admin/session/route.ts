import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_DURATION_MS, getFirebaseAdminAuth } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ configured: Boolean(getFirebaseAdminAuth()) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const auth = getFirebaseAdminAuth();
  if (!auth) {
    return NextResponse.json({ error: "Server-side administrator verification is not configured. Add FIREBASE_SERVICE_ACCOUNT_JSON to the server environment." }, { status: 503 });
  }
  let idToken = "";
  try {
    const body = await request.json();
    idToken = typeof body?.idToken === "string" ? body.idToken : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!idToken) return NextResponse.json({ error: "A Firebase ID token is required." }, { status: 400 });

  try {
    const decoded = await auth.verifyIdToken(idToken, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified || user.customClaims?.role !== "superAdmin") {
      return NextResponse.json({ error: "Access denied. A verified Super Admin role is required." }, { status: 403 });
    }
    const sessionCookie = await auth.createSessionCookie(idToken, { expiresIn: ADMIN_SESSION_DURATION_MS });
    const response = NextResponse.json({ success: true, uid: user.uid, email: user.email ?? "" }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(ADMIN_SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_SESSION_DURATION_MS / 1000,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "The administrator session could not be verified." }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
