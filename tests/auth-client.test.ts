import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  sendEmailVerification: vi.fn(),
  updateProfile: vi.fn(),
  setCustomParameters: vi.fn(),
}));

vi.mock("@/lib/firebase", () => ({ auth: { name: "test-auth" } }));
vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
  createUserWithEmailAndPassword: mocks.createUserWithEmailAndPassword,
  signInWithPopup: mocks.signInWithPopup,
  sendPasswordResetEmail: mocks.sendPasswordResetEmail,
  sendEmailVerification: mocks.sendEmailVerification,
  updateProfile: mocks.updateProfile,
  GoogleAuthProvider: class {
    setCustomParameters = mocks.setCustomParameters;
  },
}));

import { authErrorMessage, createEmailAccount, sendPasswordReset, signInWithEmail, signInWithGoogle } from "@/lib/auth-client";
import { normaliseIndianMobile } from "@/lib/utils";

describe("email and Google authentication", () => {
  beforeEach(() => vi.clearAllMocks());

  it("signs in with email and password", async () => {
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user: { uid: "u1" } });
    await expect(signInWithEmail(" person@example.com ", "secret")).resolves.toEqual({ uid: "u1" });
    expect(mocks.signInWithEmailAndPassword).toHaveBeenCalledWith({ name: "test-auth" }, "person@example.com", "secret");
  });

  it("creates an email account, sets the display name and sends verification", async () => {
    const user = { uid: "u2", email: "person@example.com" };
    mocks.createUserWithEmailAndPassword.mockResolvedValue({ user });
    await createEmailAccount("person@example.com", "password1", "Test User");
    expect(mocks.updateProfile).toHaveBeenCalledWith(user, { displayName: "Test User" });
    expect(mocks.sendEmailVerification).toHaveBeenCalledWith(user);
  });

  it("uses the Google popup provider", async () => {
    mocks.signInWithPopup.mockResolvedValue({ user: { uid: "g1" } });
    await expect(signInWithGoogle()).resolves.toEqual({ uid: "g1" });
    expect(mocks.setCustomParameters).toHaveBeenCalledWith({ prompt: "select_account" });
    expect(mocks.signInWithPopup).toHaveBeenCalled();
  });

  it("sends Firebase password-reset email", async () => {
    await sendPasswordReset("person@example.com");
    expect(mocks.sendPasswordResetEmail).toHaveBeenCalledWith({ name: "test-auth" }, "person@example.com");
  });

  it("maps common auth errors without exposing raw provider details", () => {
    expect(authErrorMessage({ code: "auth/invalid-credential" })).toBe("The email or password is incorrect.");
    expect(authErrorMessage({ code: "auth/user-not-found" })).toBe("The email or password is incorrect.");
    expect(authErrorMessage({ code: "auth/operation-not-allowed" })).toContain("not enabled");
  });
});

describe("private mobile contact validation", () => {
  it("normalises Indian contact numbers without using phone authentication", () => {
    expect(normaliseIndianMobile("98765 43210")).toBe("+919876543210");
    expect(normaliseIndianMobile("123")).toBeNull();
  });
});
