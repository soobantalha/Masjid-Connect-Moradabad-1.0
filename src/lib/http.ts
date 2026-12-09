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
      return { success: false, response: jsonResponse({ error: "Invalid request payload." }, { status: 400 }) };
    }
    return { success: true, data: parsed.data };
  } catch {
    return { success: false, response: jsonResponse({ error: "Invalid JSON request." }, { status: 400 }) };
  }
}

export const sessionCookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
  priority: "high" as const,
});
