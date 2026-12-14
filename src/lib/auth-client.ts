"use client";

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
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

const ADMIN_EMAIL_LINK_KEY = "mcm-admin-email-link-v1";

/**
 * Starts the second Super Admin factor with a real Firebase email-link
 * sign-in. Opening this single-use link proves control of the administrator
 * mailbox; merely having a previously verified Firebase account does not.
 */
export async function sendAdminEmailLink(email: string, challenge: string) {
  if (typeof window === "undefined") throw new Error("Email verification must be started in the browser.");
  const cleanEmail = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("A valid administrator email is required before the verification email can be sent.");
  }
  if (!/^[a-f0-9]{48}$/.test(challenge)) {
    throw new Error("The sign-in verification challenge is invalid. Sign in again to request a fresh email.");
  }
  const url = `${window.location.origin}/admin/verify-device?challenge=${encodeURIComponent(challenge)}`;
  await sendSignInLinkToEmail(requireAuth(), cleanEmail, {
    url,
    handleCodeInApp: true,
  });
  window.localStorage.setItem(ADMIN_EMAIL_LINK_KEY, JSON.stringify({
    email: cleanEmail,
    challenge,
    sentAt: new Date().toISOString(),
  }));
}

export function isAdminEmailSignInLink(url: string) {
  return Boolean(auth && isSignInWithEmailLink(auth, url));
}

export function pendingAdminEmailLink(challenge: string) {
  if (typeof window === "undefined") return "";
  try {
    const saved = JSON.parse(window.localStorage.getItem(ADMIN_EMAIL_LINK_KEY) ?? "{}") as {
      email?: unknown;
      challenge?: unknown;
    };
    return saved.challenge === challenge && typeof saved.email === "string" ? saved.email : "";
  } catch {
    return "";
  }
}

export async function completeAdminEmailLink(email: string, url: string) {
  const user = (await signInWithEmailLink(requireAuth(), email.trim(), url)).user;
  if (typeof window !== "undefined") window.localStorage.removeItem(ADMIN_EMAIL_LINK_KEY);
  return user;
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
    "auth/operation-not-allowed": "Email-link sign-in is not enabled. In Firebase Authentication → Sign-in method, enable Email/Password and Email link (passwordless sign-in).",
    "auth/unauthorized-domain": "This website domain is not authorised in Firebase Authentication. Add the exact domain under Authentication → Settings → Authorized domains.",
    "auth/unauthorized-continue-uri": "The email-link return domain is not authorised. Add this exact website domain under Firebase Authentication → Settings → Authorized domains, then send the email again.",
    "auth/invalid-continue-uri": "The email-link return address is invalid. Check the deployed website domain and NEXT_PUBLIC_SITE_URL.",
    "auth/missing-continue-uri": "The email-link return address is missing. Set NEXT_PUBLIC_SITE_URL to the deployed website URL and redeploy.",
    "auth/invalid-api-key": "The Firebase web API key is invalid. Check NEXT_PUBLIC_FIREBASE_API_KEY and redeploy.",
    "auth/app-not-authorized": "This website is not authorised to use the Firebase project. Check the Firebase web app configuration and authorised domains.",
    "auth/quota-exceeded": "Firebase email-link quota exceeded. Free Spark projects allow only 5 email-link sign-in emails/day. Use the already-sent link, wait for the daily reset, or upgrade the Firebase project to Blaze. Pressing Resend will not work today.",
    "auth/missing-email": "Enter the administrator email address before requesting the verification email.",
    "auth/invalid-dynamic-link-domain": "The email-link domain is not authorised for this Firebase project. Check Firebase Authentication → Settings → Authorized domains.",
    "auth/admin-restricted-operation": "Firebase blocked this email operation. Check that Email link sign-in is enabled and this domain is authorised.",
    "auth/expired-action-code": "This email link has expired. Request a new email and open the newest link.",
    "auth/invalid-action-code": "This email link is invalid or has already been used. Request a new email.",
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

/**
 * Sends a Firebase account-verification email to the currently signed-in
 * administrator. A fresh email-link challenge cannot be issued until the
 * owner's Firebase Auth account itself is verified.
 */
export async function sendAccountEmailVerification(email: string) {
  const current = requireAuth().currentUser;
  if (!current) {
    throw new Error("Your sign-in session expired. Enter the administrator email and password, then request account verification again.");
  }
  if (current.email?.trim().toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error("The signed-in account does not match the administrator email.");
  }
  if (current.emailVerified) return "already-verified" as const;
  await sendEmailVerification(current);
  return "sent" as const;
}
