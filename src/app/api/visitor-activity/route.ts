import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { visitorActivitySchema } from "@/lib/schemas";
import { recordVisitorActivityDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Records private, first-party section usage against an existing visitor row. */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin activity requests are not allowed." }, { status: 403 });
  }
  const body = await readJsonBody(request, visitorActivitySchema);
  if (!body.success) return body.response;
  try {
    const recorded = await recordVisitorActivityDirect(body.data);
    return jsonResponse({ success: true, recorded });
  } catch (error) {
    console.error("Visitor activity write failed", error instanceof Error ? error.message : "unknown error");
    // Activity reporting is non-critical; never interrupt the visitor journey.
    return jsonResponse({ success: false, recorded: false });
  }
}