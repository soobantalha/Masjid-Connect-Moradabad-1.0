"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { ArrowRight, BadgeCheck, CircleAlert, LoaderCircle, MailCheck, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { adminDeviceId } from "@/lib/admin-device-client";
import {
  isAdminEmailSignInLink,
  pendingAdminEmailLink,
} from "@/lib/auth-client";

type VerificationState = "checking" | "email" | "verifying" | "password" | "error";

export default function AdminDeviceVerificationPage() {
  const router = useRouter();
  const started = useRef(false);
  const [state, setState] = useState<VerificationState>("checking");
  const [message, setMessage] = useState("Confirming your secure email link…");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const challenge = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("challenge") ?? ""
    : "";

  async function verifyMailbox(address: string, url: string, loginChallenge: string) {
    if (!auth) throw new Error("Firebase Authentication is not configured on this website.");
    if (!/^[a-f0-9]{48}$/.test(loginChallenge)) {
      throw new Error("The verification link is missing a valid sign-in challenge.");
    }
    // Firebase's email-link redirect carries a one-time oobCode. Exchange it
    // on the server instead of relying on whichever Firebase user happens to
    // be signed in in this browser (a password tab may still be open).
    const oobCode = new URL(url).searchParams.get("oobCode") ?? "";
    if (oobCode.length < 16) {
      throw new Error("This email link is missing its one-time security code. Return to admin sign-in and request a fresh email.");
    }
    setState("verifying");
    setMessage("Verifying your mailbox and securing this sign-in…");
    const response = await fetch("/api/admin/device/verify-link", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: address.trim(),
        oobCode,
        challenge: loginChallenge,
        deviceId: adminDeviceId(),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result.error === "string" ? result.error : "This email link could not be verified.");
    }
    // The password step must start cleanly; a previous password session in
    // this browser is not the email-link proof and must not be reused.
    await signOut(auth).catch(() => undefined);
    setEmail(typeof result.email === "string" && result.email ? result.email : address.trim());
    setPassword("");
    setState("password");
    setMessage("Your mailbox is verified. Enter your administrator password to trust this browser/device and open the secure workspace.");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const loginChallenge = new URLSearchParams(window.location.search).get("challenge") ?? "";
    if (!/^[a-f0-9]{48}$/.test(loginChallenge)) {
      setState("error");
      setMessage("The verification link is missing its sign-in challenge. Request a fresh email from the admin sign-in page.");
      return;
    }
    if (!isFirebaseConfigured || !auth) {
      setState("error");
      setMessage("Firebase Authentication is not configured on this website.");
      return;
    }
    if (!isAdminEmailSignInLink(window.location.href)) {
      setState("error");
      setMessage("Open this page from the latest secure sign-in link sent to your administrator email. A normal browser visit cannot complete verification.");
      return;
    }
    const savedEmail = pendingAdminEmailLink(loginChallenge);
    if (!savedEmail) {
      setState("email");
      setMessage("Confirm the administrator email address that received this secure link.");
      return;
    }
    setEmail(savedEmail);
    void verifyMailbox(savedEmail, window.location.href, loginChallenge).catch(async (error) => {
      await signOut(auth!).catch(() => undefined);
      setState("error");
      setMessage(error instanceof Error ? error.message : "The email link could not be validated.");
    });
  }, []);

  async function submitEmail(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      await verifyMailbox(email, window.location.href, challenge);
    } catch (error) {
      if (auth) await signOut(auth!).catch(() => undefined);
      setState("error");
      setMessage(error instanceof Error ? error.message : "The email link could not be validated.");
    } finally {
      setBusy(false);
    }
  }

  async function completeSignIn(event: React.FormEvent) {
    event.preventDefault();
    if (!auth || !challenge) return;
    setBusy(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const session = await fetch("/api/admin/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken: await credential.user.getIdToken(true),
          deviceId: adminDeviceId(),
          loginChallengeId: challenge,
          confirmationPassword: password,
        }),
      });
      const result = await session.json().catch(() => ({}));
      if (!session.ok) {
        throw new Error(typeof result.error === "string" ? result.error : "The secure session could not be created.");
      }
      window.localStorage.removeItem("mcm-admin-pending-challenge");
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Secure sign-in could not be completed.");
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  const verifying = state === "checking" || state === "verifying";
  return <main className="flex min-h-screen max-w-full items-center justify-center overflow-x-clip bg-[#071915] px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-white">
    <div className="w-full min-w-0 max-w-lg rounded-[32px] border border-white/10 bg-white/5 p-5 text-center shadow-2xl sm:p-10">
      <div className="flex min-w-0 max-w-full justify-center overflow-hidden"><Logo /></div>
      <span className="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-full bg-champagne/15 text-champagne">
        {verifying ? <LoaderCircle size={29} className="animate-spin" /> : state === "password" ? <BadgeCheck size={30} /> : state === "email" ? <MailCheck size={30} /> : <CircleAlert size={30} />}
      </span>
      <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-champagne">Super Admin email security</p>
      <h1 className="mt-3 font-display text-[30px] font-bold tracking-[-.04em]">{state === "password" ? "Email verified" : state === "email" ? "Confirm your email" : verifying ? "Verifying this sign-in" : "Verification needed"}</h1>
      <p className="mx-auto mt-4 min-w-0 max-w-md break-words text-[15px] leading-7 text-white/60">{message}</p>

      {state === "email" && <form onSubmit={submitEmail} className="mt-7 space-y-4 text-left">
        <label className="block"><span className="mb-2 block text-[12px] font-bold text-white/70">Administrator email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-[54px] w-full min-w-0 max-w-full rounded-[15px] border border-white/15 bg-white/10 px-4 text-[16px] text-white outline-none focus:border-champagne" autoComplete="email" required autoFocus /></label>
        <button disabled={busy || !email.trim()} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <MailCheck size={17} />}Verify this email link</button>
      </form>}

      {state === "password" && <form onSubmit={completeSignIn} className="mt-7 space-y-4 text-left">
        <label className="block"><span className="mb-2 block text-[12px] font-bold text-white/70">Administrator email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-[54px] w-full min-w-0 max-w-full rounded-[15px] border border-white/15 bg-white/10 px-4 text-[16px] text-white outline-none focus:border-champagne" autoComplete="username" required /></label>
        <label className="block"><span className="mb-2 block text-[12px] font-bold text-white/70">Password</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-[54px] w-full min-w-0 max-w-full rounded-[15px] border border-white/15 bg-white/10 px-4 text-[16px] text-white outline-none focus:border-champagne" autoComplete="current-password" required autoFocus /></label>
        <button disabled={busy || !email || !password} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <ShieldCheck size={17} />}Open secure workspace</button>
        <p className="text-center text-[11px] leading-5 text-white/40">The password is checked with Firebase and verified again on the server. This browser/device will be trusted for future password sign-ins.</p>
      </form>}

      {state === "error" && <div className="mt-7 flex flex-col gap-3"><Link href="/admin/login" className="primary-button">Return to admin sign in<ArrowRight size={16} /></Link><p className="text-[11px] leading-5 text-white/40">If you opened the email on another device, return to the original sign-in tab and choose “I’ve opened the email link”.</p></div>}
      {verifying && <p className="mt-7 flex min-w-0 max-w-full items-start justify-center gap-2 break-words text-[11px] text-white/40"><ShieldCheck size={13} className="mt-0.5 shrink-0" /><span className="min-w-0">A normal visit or a previously verified account cannot pass this step without the email link.</span></p>}
    </div>
  </main>;
}
