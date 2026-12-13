import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { zimmedarRegistrationSchema } from "@/lib/schemas";
import { normaliseIndianMobile } from "@/lib/utils";
import { syncZimmedarAccountDirect, syncZimmedarRequestDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class RegistrationError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * Creates the applicant's private profile and verification request atomically.
 * The browser no longer needs direct Firestore write permission for this step,
 * which also guarantees that a pre-approval profile exists for admin notes.
 */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse({ error: "Server-side Mosque Manager registration is not configured." }, { status: 503 });
  }

  const body = await readJsonBody(request, zimmedarRegistrationSchema);
  if (!body.success) return body.response;

  try {
    const verified = await auth.verifyIdToken(body.data.idToken, true)
      .then(async (decoded) => ({ decoded, user: await auth.getUser(decoded.uid) }))
      .catch(() => null);
    if (!verified) throw new RegistrationError("Your sign-in session could not be verified.", 401);
    const { decoded, user } = verified;
    if (user.disabled || !user.emailVerified || !user.email) {
      throw new RegistrationError("Verify your email before submitting the mosque request.", 403);
    }
    const provider = decoded.firebase?.sign_in_provider;
    if (provider !== "password" && provider !== "google.com") {
      throw new RegistrationError("Use a verified email/password or Google account.", 403);
    }
    const mobilePrivate = normaliseIndianMobile(body.data.mobile);
    if (!mobilePrivate) throw new RegistrationError("Enter a valid mobile number.", 400);

    const requestRef = db.collection("zimmedar_requests").doc(user.uid);
    const profileRef = db.collection("users").doc(user.uid);
    let existingStatus = "";

    await db.runTransaction(async (transaction) => {
      const [requestSnap, profileSnap] = await Promise.all([
        transaction.get(requestRef),
        transaction.get(profileRef),
      ]);
      if (requestSnap.exists) {
        const existing = requestSnap.data();
        if (existing?.ownerUid && existing.ownerUid !== user.uid) {
          throw new RegistrationError("This verification request belongs to a different account.", 403);
        }
        existingStatus = typeof existing?.status === "string" ? existing.status : "pending";
        return;
      }

      const profileStatus = profileSnap.data()?.status;
      const profileRole = profileSnap.data()?.role;
      if (
        profileSnap.exists
        && (profileStatus !== "pending" || (typeof profileRole === "string" && profileRole !== "zimmedar"))
      ) {
        throw new RegistrationError("This account already has a Mosque Manager profile. Sign in to view its status.", 409);
      }

      const now = FieldValue.serverTimestamp();
      const common = {
        fullName: body.data.fullName,
        email: user.email,
        emailVerified: true,
        authProvider: provider,
        mobilePrivate,
      };
      transaction.set(requestRef, {
        ownerUid: user.uid,
        ...common,
        mosqueName: body.data.mosqueName,
        mosqueAddress: body.data.mosqueAddress,
        locality: body.data.locality,
        city: "Moradabad",
        state: "Uttar Pradesh",
        applicantRole: body.data.applicantRole,
        position: body.data.position || "Not specified",
        imamName: body.data.imamName ?? null,
        mutawalliName: body.data.mutawalliName ?? null,
        maktabAvailable: body.data.maktabAvailable,
        maktabDetails: body.data.maktabDetails || null,
        janazahAvailable: body.data.janazahAvailable,
        charpaiAvailable: body.data.charpaiAvailable,
        charpaiCount: body.data.charpaiCount,
        facilities: body.data.facilities,
        mosqueOfficialPhone: body.data.officialPhone || null,
        publicContactName: body.data.publicContactName ?? null,
        publicContactPhone: body.data.publicContactPhone ?? null,
        googleMapsUrl: body.data.googleMapsUrl ?? null,
        latitude: body.data.latitude ?? null,
        longitude: body.data.longitude ?? null,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
      transaction.set(profileRef, {
        displayName: common.fullName,
        email: common.email,
        emailVerified: true,
        authProvider: provider,
        mobilePrivate,
        role: "zimmedar",
        status: "pending",
        createdAt: profileSnap.exists ? profileSnap.data()?.createdAt ?? now : now,
        updatedAt: now,
      }, { merge: true });
    });

    if (existingStatus) {
      return jsonResponse({ success: true, existing: true, status: existingStatus });
    }

    // Automatic server-side mirror: submitting the website form must not
    // require a later manual "Synchronize now" action in the admin dashboard.
    await Promise.all([
      syncZimmedarRequestDirect(user.uid),
      syncZimmedarAccountDirect(user.uid),
    ]);
    // Integration health is deliberately not exposed on the public
    // registration response; it belongs only in authorised admin/manager views.
    return jsonResponse({
      success: true,
      existing: false,
      status: "pending",
    });
  } catch (error) {
    if (error instanceof RegistrationError) {
      return jsonResponse({ error: error.message }, { status: error.status });
    }
    console.error("Mosque Manager registration failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "Your verification request could not be submitted." }, { status: 500 });
  }
}
