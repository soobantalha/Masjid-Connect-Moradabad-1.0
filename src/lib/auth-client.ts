"use client";

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from "firebase/auth";
import { auth } from "./firebase";
import { forgetManagerIdentity, rememberManagerIdentity } from "./manager-identity";

function requireAuth() {
  if (!auth) throw new Error("Firebase Authentication is not configured. Add the public Firebase environment values first.");
  return auth;
}

export async function signInWithEmail(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
  return credential.user;
}

export async function createEmailAccount(email: string, password: string, displayName: string) {
  const credential = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
  await updateProfile(credential.user, { displayName: displayName.trim() });
  await sendEmailVerification(credential.user);
  return credential.user;
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(requireAuth(), provider);
  return credential.user;
}

export async function sendPasswordReset(email: string) {
  await sendPasswordResetEmail(requireAuth(), email.trim());
}

export async function resendEmailVerification(user: User) {
  await sendEmailVerification(user);
}

/**
 * Starts the new-device Super Admin email round-trip. Firebase sends the
 * verification message; the continue URL returns to the app after the
 * administrator opens it on the device being authorised.
 */
export async function sendAdminDeviceVerification(user: User, challenge: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${origin}/admin/verify-device?challenge=${encodeURIComponent(challenge)}`;
  await sendEmailVerification(user, { url, handleCodeInApp: false });
}


export async function establishZimmedarSession(user: User) {
  const response = await fetch("/api/manager/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: await user.getIdToken(true) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Server-side Mosque Manager verification failed.");
  const profile = result.profile as { uid: string; displayName: string; mosqueId: string; status: string; role: string };
  rememberManagerIdentity(profile);
  return profile;
}

export async function clearZimmedarSession() {
  forgetManagerIdentity();
  await fetch("/api/manager/session", { method: "DELETE" }).catch(() => undefined);
}

export async function clearAdminSession() {
  await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
}

export function authErrorMessage(cause: unknown, fallback = "Authentication failed. Please try again.") {
  const code = typeof cause === "object" && cause && "code" in cause ? String(cause.code) : "";
  const messages: Record<string, string> = {
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/wrong-password": "The email or password is incorrect.",
    "auth/user-not-found": "The email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/email-already-in-use": "An account already exists for this email. Sign in instead.",
    "auth/weak-password": "Choose a stronger password with at least 8 characters.",
    "auth/user-disabled": "This account has been disabled. Contact the Super Admin.",
    "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/popup-closed-by-user": "Google sign-in was closed before completion.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in popup. Allow popups and try again.",
    "auth/cancelled-popup-request": "Google sign-in was cancelled.",
    "auth/account-exists-with-different-credential": "This email already uses a different sign-in method. Sign in with email and password.",
    "auth/operation-not-allowed": "This sign-in provider is not enabled in Firebase Authentication.",
    "auth/unauthorized-domain": "This website domain is not authorised in Firebase Authentication.",
    "permission-denied": "Firestore permission denied. Deploy the project Firestore rules, then try again.",
    "unauthenticated": "Your sign-in session has expired. Sign in again.",
    "unavailable": "Firestore is temporarily unavailable. Check your connection and try again.",
    "already-exists": "A verification request already exists for this account.",
  };
  if (messages[code]) return messages[code];
  // Application errors created by our own validated flows are safe to show.
  // Unknown provider errors stay hidden because they may contain internals.
  if (!code && cause instanceof Error && cause.message.trim()) return cause.message;
  return fallback;
}

export type ZimmedarAccountRecord = Record<string, unknown> | null;

export async function fetchZimmedarAccount(user: User) {
  const response = await fetch("/api/manager/account", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: await user.getIdToken(true) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof result.error === "string" ? result.error : "Your account status could not be verified.");
  }
  return result as {
    profile: ZimmedarAccountRecord;
    request: ZimmedarAccountRecord;
    emailVerified: boolean;
  };
}
