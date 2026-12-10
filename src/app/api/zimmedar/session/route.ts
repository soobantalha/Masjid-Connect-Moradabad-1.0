import {
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
  ZIMMEDAR_SESSION_COOKIE,
  ZIMMEDAR_SESSION_DURATION_MS,
} from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody, sessionCookieOptions } from "@/lib/http";
import { sessionRequestSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return jsonResponse({
    configured: Boolean(getFirebaseAdminAuth() && getFirebaseAdminDb()),
  });
}

/**
 * Creates a Mosque Manager browser session only after the server has verified the
 * Firebase identity, custom claims and current private user record.
 */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin session requests are not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse(
      { error: "Server-side Mosque Manager verification is not configured." },
      { status: 503 },
    );
  }

  const body = await readJsonBody(request, sessionRequestSchema);
  if (!body.success) return body.response;

  try {
    const decoded = await auth.verifyIdToken(body.data.idToken, true);
    const user = await auth.getUser(decoded.uid);
    const claims = user.customClaims ?? {};
    const mosqueId = claims.mosqueId;
    if (user.disabled || !user.emailVerified || claims.role !== "zimmedar" || typeof mosqueId !== "string") {
      return jsonResponse(
        { error: "This account does not have approved, active Mosque Manager access." },
        { status: 403 },
      );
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
      return jsonResponse(
        { error: "This account does not have approved, active Mosque Manager access." },
        { status: 403 },
      );
    }

    const sessionCookie = await auth.createSessionCookie(body.data.idToken, {
      expiresIn: ZIMMEDAR_SESSION_DURATION_MS,
    });
    const response = jsonResponse({
      success: true,
      profile: {
        uid: user.uid,
        displayName: profile.displayName || user.displayName || "Mosque Manager",
        mosqueId,
        status: "active",
        role: "zimmedar",
      },
    });
    response.cookies.set(
      ZIMMEDAR_SESSION_COOKIE,
      sessionCookie,
      sessionCookieOptions(ZIMMEDAR_SESSION_DURATION_MS / 1000),
    );
    return response;
  } catch {
    return jsonResponse(
      { error: "The Mosque Manager session could not be verified." },
      { status: 401 },
    );
  }
}

export async function DELETE() {
  const response = jsonResponse({ success: true });
  response.cookies.set(ZIMMEDAR_SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
