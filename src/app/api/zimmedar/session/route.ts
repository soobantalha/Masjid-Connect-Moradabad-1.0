import { NextResponse } from "next/server";
import { getFirebaseAdminAuth, getFirebaseAdminDb, ZIMMEDAR_SESSION_COOKIE, ZIMMEDAR_SESSION_DURATION_MS } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function GET() {
  return NextResponse.json(
    { configured: Boolean(getFirebaseAdminAuth() && getFirebaseAdminDb()) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Creates a Zimmedar browser session only after the server has verified the
 * Firebase identity, custom claims and the current private user record.
 * Pending, rejected, suspended, revoked and cross-mosque accounts are denied.
 */
export async function POST(request: Request) {
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return NextResponse.json(
      { error: "Server-side Zimmedar verification is not configured. Add FIREBASE_SERVICE_ACCOUNT_JSON to the server environment." },
      { status: 503 },
    );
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
      return NextResponse.json(
        { error: "This account does not have approved, active Zimmedar access." },
        { status: 403 },
      );
    }

    const sessionCookie = await auth.createSessionCookie(idToken, { expiresIn: ZIMMEDAR_SESSION_DURATION_MS });
    const response = NextResponse.json(
      {
        success: true,
        profile: {
          uid: user.uid,
          displayName: profile.displayName || user.displayName || "Zimmedar",
          mosqueId,
          status: "active",
          role: "zimmedar",
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(ZIMMEDAR_SESSION_COOKIE, sessionCookie, sessionCookieOptions(ZIMMEDAR_SESSION_DURATION_MS / 1000));
    return response;
  } catch {
    return NextResponse.json({ error: "The Zimmedar session could not be verified." }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ZIMMEDAR_SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
