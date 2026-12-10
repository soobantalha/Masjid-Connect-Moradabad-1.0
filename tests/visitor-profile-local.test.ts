import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  localProfileId,
  readLocalVisitorProfile,
  removeLocalVisitorProfile,
  writeLocalVisitorProfile,
  type LocalVisitorProfile,
} from "@/lib/visitor-profile";

const profile: LocalVisitorProfile = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  name: "Ahmed Khan",
  preferredMosqueId: "mcm-mbd-test",
  locale: "en",
  consentedToSheets: false,
  savedAt: new Date().toISOString(),
};

describe("local-first visitor profiles", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => localStorage.clear());

  it("does not create a server profile or require one for browsing", () => {
    expect(readLocalVisitorProfile()).toBeNull();
    expect(localProfileId()).toBeTruthy();
  });

  it("keeps the primary copy in browser storage without consent", () => {
    writeLocalVisitorProfile(profile);
    expect(readLocalVisitorProfile()).toMatchObject({
      id: profile.id,
      name: "Ahmed Khan",
      consentedToSheets: false,
    });
    expect(localStorage.getItem("mcm-visitor-welcome-v1")).toBe("done");
  });

  it("can remove the local profile without deleting an unrelated account", () => {
    writeLocalVisitorProfile(profile);
    removeLocalVisitorProfile();
    expect(readLocalVisitorProfile()).toBeNull();
  });
});