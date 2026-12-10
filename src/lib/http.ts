import { NextResponse } from "next/server";
import type { z } from "zod";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;

export function jsonResponse(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  Object.entries(NO_STORE).forEach(([key, value]) => headers.set(key, value));
  return NextResponse.json(body, { ...init, headers });
}

export function isTrustedMutation(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser clients do not send Origin.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  const protocol = request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  return origin === `${protocol}://${host}` || origin === configured;
}

export async function readJsonBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
  maxBytes = 32_768,
): Promise<{ success: true; data: z.infer<T> } | { success: false; response: NextResponse }> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(length) && length > maxBytes) {
    return { success: false, response: jsonResponse({ error: "Request body is too large." }, { status: 413 }) };
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { success: false, response: jsonResponse({ error: "Content-Type must be application/json." }, { status: 415 }) };
  }
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > maxBytes) {
      return { success: false, response: jsonResponse({ error: "Request body is too large." }, { status: 413 }) };
    }
    const parsed = schema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return {
        success: false,
        response: jsonResponse(
          { error: `${field}${issue?.message ?? "Invalid request payload."}` },
          { status: 400 },
        ),
      };
    }
    return { success: true, data: parsed.data };
  } catch {
    return { success: false, response: jsonResponse({ error: "Invalid JSON request." }, { status: 400 }) };
  }
}

/**
 * Converts infrastructure failures into actionable, non-secret messages for
 * privileged operators. Unknown provider details stay in server logs.
 */
export function serverErrorMessage(error: unknown, fallback: string) {
  const code = typeof error === "object" && error && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  const message = error instanceof Error ? error.message : "";
  if (/permission[-_ ]denied|insufficient permissions|PERMISSION_DENIED/i.test(`${code} ${message}`)) {
    return "Firestore denied the server operation. Confirm the Vercel service account belongs to this Firebase project and has the Cloud Datastore User role.";
  }
  if (/unauthenticated|invalid.*credential|UNAUTHENTICATED/i.test(`${code} ${message}`)) {
    return "The server credential could not be authenticated. Check FIREBASE_SERVICE_ACCOUNT_JSON in Vercel and redeploy.";
  }
  if (/not[-_ ]found|NOT_FOUND/i.test(`${code} ${message}`) && /database|firestore/i.test(message)) {
    return "The Firestore database was not found. Confirm the Firebase project ID and create the default Firestore database.";
  }
  if (/requires an index|failed-precondition|FAILED_PRECONDITION/i.test(`${code} ${message}`)) {
    return "Firestore needs an index for this query. Deploy the supplied firestore.indexes.json and try again.";
  }
  if (/quota|RESOURCE_EXHAUSTED/i.test(`${code} ${message}`)) {
    return "The Firebase or Google API quota was exhausted. Try again later or review the project quota.";
  }
  return code && code !== "unknown" ? `${fallback} Server code: ${code}.` : fallback;
}

export const sessionCookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
  priority: "high" as const,
});
