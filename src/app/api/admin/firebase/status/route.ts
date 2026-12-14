import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { jsonResponse, serverErrorMessage } from "@/lib/http";
import { getFirebaseHealthReport } from "@/lib/firebase-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    await requireSuperAdminAccess();
    return jsonResponse(await getFirebaseHealthReport());
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Unable to build Firebase health report", error);
    return jsonResponse(
      { error: serverErrorMessage(error, "Firebase health could not be checked.") },
      { status: 500 },
    );
  }
}
