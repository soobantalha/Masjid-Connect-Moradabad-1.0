import { describe, expect, it } from "vitest";
import { selectAccountStatus } from "@/lib/account-status";

describe("Zimmedar account status selection", () => {
  it("shows an evidence request and its note instead of the stale pending profile", () => {
    const result = selectAccountStatus({
      profile: { status: "pending", role: "zimmedar" },
      request: { status: "evidence-requested", reviewNote: "Please confirm the committee role." },
      emailVerified: true,
      email: "zimmedar@example.com",
    });
    expect(result).toMatchObject({ status: "evidence-requested", reviewNote: "Please confirm the committee role." });
  });

  it("uses the active profile after approval", () => {
    const result = selectAccountStatus({
      profile: { status: "active", role: "zimmedar", mosqueId: "mcm-mbd-test" },
      request: { status: "approved", mosqueId: "mcm-mbd-test" },
      emailVerified: true,
    });
    expect(result).toMatchObject({ status: "active", mosqueId: "mcm-mbd-test" });
  });

  it("does not let a stale approved request hide a suspended profile", () => {
    const result = selectAccountStatus({
      profile: { status: "suspended", role: "zimmedar", mosqueId: "mcm-mbd-test" },
      request: { status: "approved", mosqueId: "mcm-mbd-test" },
      emailVerified: true,
    });
    expect(result).toMatchObject({ status: "suspended" });
  });

  it("treats a pending profile without a request as incomplete registration", () => {
    const result = selectAccountStatus({
      profile: { status: "pending", role: "zimmedar" },
      request: null,
      emailVerified: true,
      email: "zimmedar@example.com",
    });
    expect(result).toMatchObject({ status: "not-found" });
  });

  it("distinguishes new and unverified accounts", () => {
    expect(selectAccountStatus({ profile: null, request: null, emailVerified: true })).toMatchObject({ status: "not-found" });
    expect(selectAccountStatus({ profile: null, request: null, emailVerified: false })).toMatchObject({ status: "email-unverified" });
  });
});
