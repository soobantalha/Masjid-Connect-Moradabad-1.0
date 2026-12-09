// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dateFromKey, dateKeyInMoradabad, displayClock, getScheduleForMosque } from "@/lib/prayer";
import { isTrustedMutation, readJsonBody, sessionCookieOptions } from "@/lib/http";
import { sessionRequestSchema } from "@/lib/schemas";

describe("runtime validation and security helpers", () => {
  it("requires a reasonably sized ID token and rejects extra fields", () => {
    expect(sessionRequestSchema.safeParse({ idToken: "short" }).success).toBe(false);
    expect(sessionRequestSchema.safeParse({ idToken: "a".repeat(24), role: "superAdmin" }).success).toBe(false);
    expect(sessionRequestSchema.safeParse({ idToken: "a".repeat(24) }).success).toBe(true);
  });

  it("rejects oversized and non-JSON session requests", async () => {
    const large = new Request("https://example.test/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": "999999" },
      body: "{}",
    });
    const largeResult = await readJsonBody(large, sessionRequestSchema);
    expect(largeResult.success).toBe(false);
    if (!largeResult.success) expect(largeResult.response.status).toBe(413);

    const text = new Request("https://example.test/api/session", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "{}",
    });
    const textResult = await readJsonBody(text, sessionRequestSchema);
    expect(textResult.success).toBe(false);
    if (!textResult.success) expect(textResult.response.status).toBe(415);
  });

  it("blocks browser cross-origin session writes", () => {
    const request = new Request("https://mcm.example/api/admin/session", {
      method: "POST",
      headers: { Origin: "https://attacker.example", Host: "mcm.example" },
    });
    expect(isTrustedMutation(request)).toBe(false);
  });

  it("uses secure cookie defaults in production", () => {
    expect(sessionCookieOptions(60)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", priority: "high" });
  });
});

describe("Moradabad date handling", () => {
  it("formats a stable ISO date key instead of relying on locale output", () => {
    expect(dateKeyInMoradabad(new Date("2026-12-09T12:00:00+05:30"))).toBe("2026-12-09");
    expect(dateFromKey("2026-12-09").toISOString()).toBe("2026-12-09T06:30:00.000Z");
  });

  it("uses the requested date for calculated fallback schedules", () => {
    const schedule = getScheduleForMosque("unknown", "2026-06-21");
    expect(schedule.date).toBe("2026-06-21");
    expect(schedule.source).toBe("calculated-estimate");
    expect(schedule.timings.fajr.azaan).toMatch(/^\d{2}:\d{2}$/);
  });

  it("handles malformed display clocks safely", () => {
    expect(displayClock("25:99")).toBe("—");
    expect(displayClock("05:07")).toBe("5:07 AM");
  });
});
