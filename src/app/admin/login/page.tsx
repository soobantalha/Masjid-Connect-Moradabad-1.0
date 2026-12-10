"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { reload, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import { ArrowLeft, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { authErrorMessage, clearAdminSession, sendAdminDeviceVerification, sendPasswordReset, signInWithGoogle } from "@/lib/auth-client";
import { adminDeviceId } from "@/lib/admin-device-client";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [devicePending, setDevicePending] = useState(false);
  const [deviceEmail, setDeviceEmail] = useState("");
  const [deviceChallenge, setDeviceChallenge] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("denied")) setError("This account does not have active administrator or team access.");
    if (params.has("deviceVerified")) setNotice("Device verified. Sign in again to open the admin workspace.");
  }, []);

  async function startAdminSession(user: import("firebase/auth").User, sendVerification: boolean) {
    // Never leave an older admin cookie usable while a new device is checked.
    await clearAdminSession();
    const response = await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: await user.getIdToken(true), deviceId: adminDeviceId() }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 403 && result.deviceVerificationRequired && typeof result.verificationId === "string") {
      setDevicePending(true);
      setDeviceEmail(typeof result.email === "string" ? result.email : user.email ?? "");
      setDeviceChallenge(result.verificationId);
      if (sendVerification) {
        await sendAdminDeviceVerification(user, result.verificationId);
        setNotice(`We sent a verification email to ${typeof result.email === "string" ? result.email : user.email}. Open it on this device, then return here.`);
      } else {
        setNotice("We are still waiting for this device to be verified. Open the email on this device, or resend it below.");
      }
      return false;
    }
    if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Server-side administrator verification failed.");
    return true;
  }

  async function completeSignIn(user: import("firebase/auth").User) {
    const complete = await startAdminSession(user, true);
    if (!complete) return;
    router.replace("/admin");
    router.refresh();
  }

  async function retryDeviceVerification() {
    if (!auth?.currentUser) {
      setDevicePending(false);
      setError("Your sign-in session ended. Sign in again to request a new verification email.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await reload(auth.currentUser);
      await completeSignIn(auth.currentUser);
    } catch (cause) {
      setError(authErrorMessage(cause, "Device verification is not complete yet."));
    } finally {
      setBusy(false);
    }
  }

  async function resendDeviceVerification() {
    if (!auth?.currentUser || !deviceChallenge) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await sendAdminDeviceVerification(auth.currentUser, deviceChallenge);
      setNotice(`Verification email sent again to ${deviceEmail}. Open it on this device.`);
    } catch (cause) {
      setError(authErrorMessage(cause, "The verification email could not be sent."));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!auth) return setError("Firebase Authentication is not configured. Add the production environment values before administrator sign-in can operate.");
    setBusy(true); setError("");
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      await completeSignIn(credential.user);
    } catch (cause) { setError(authErrorMessage(cause, "Sign-in failed.")); } finally { setBusy(false); }
  }


  async function googleSignIn() {
    if (!auth) return setError("Firebase Authentication is not configured.");
    setBusy(true); setError(""); setNotice("");
    try {
      const user = await signInWithGoogle();
      await completeSignIn(user);
    } catch (cause) {
      setError(authErrorMessage(cause, "Google administrator sign-in failed."));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!email.trim()) return setError("Enter your administrator email first.");
    setBusy(true); setError(""); setNotice("");
    try {
      await sendPasswordReset(email);
      setNotice("Password reset email sent. Use the secure link to choose a new password.");
    } catch (cause) {
      if (typeof cause === "object" && cause && "code" in cause && cause.code === "auth/user-not-found") {
        setNotice("If an account exists for this email, a password reset link has been sent.");
      } else {
        setError(authErrorMessage(cause, "Unable to send the password reset email."));
      }
    } finally { setBusy(false); }
  }

  return <div className="grid min-h-screen bg-[#071915] text-white lg:grid-cols-[1.05fr_.95fr]"><section className="geo-pattern relative hidden flex-col justify-between p-12 lg:flex"><div><Logo /></div><div className="max-w-xl"><div className="inline-flex items-center gap-2 rounded-full border border-champagne/20 bg-champagne/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-champagne"><ShieldCheck size={13} />Restricted administration</div><h1 className="mt-7 font-display text-5xl font-bold leading-[1.08] tracking-[-.05em]">Govern the network with clarity and accountability.</h1><p className="mt-6 text-base leading-8 text-white/50">Mosque verification, prayer monitoring, events, notifications, reporting and security — in one restricted workspace.</p></div><p className="text-xs text-white/30">Authorised Sooban Talha Technologies personnel only.</p></section><section className="flex items-center justify-center bg-[#f5f6f3] px-5 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-ink dark:bg-[#0b241e] dark:text-white sm:p-10"><div className="w-full max-w-md"><div className="mb-8 lg:hidden"><Logo /></div><Link href="/" className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={14} />Return to public website</Link><div className="mt-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><LockKeyhole size={20} /></div><p className="eyebrow mt-7">Restricted access</p><h2 className="mt-2 font-display text-[34px] font-bold leading-[1.1] tracking-[-.045em]">Admin team sign in</h2><p className="mt-3 text-[15px] leading-7 text-slate-500">Super Admin and invited team members can sign in with a verified email. The server checks the owner role or active team membership and assigned permissions.</p>
    {!isFirebaseConfigured && <div className="mt-6 flex gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>Firebase is not configured. Add the required public Firebase environment values and redeploy to enable administrator authentication.</p></div>}
    {error && <div className="mt-5 flex gap-2 rounded-xl border border-rose-500/20 bg-rose-50 p-3 text-xs leading-5 text-rose-800"><CircleAlert size={15} className="mt-0.5 shrink-0" />{error}</div>}
    {notice && <div className="mt-5 rounded-xl border border-emerald-600/20 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</div>}
    {devicePending ? <div className="mt-7 rounded-[26px] border border-champagne/30 bg-champagne/10 p-5"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-950 text-champagne"><ShieldCheck size={20} /></span><div><p className="text-sm font-bold">Verify this new device</p><p className="mt-1 text-xs text-slate-500">{deviceEmail}</p></div></div><p className="mt-4 text-xs leading-6 text-slate-600">For Super Admin protection, a verification email must be opened on this device before a session is issued. Open the message, return to this tab, then select “I’ve verified this device”.</p><div className="mt-5 flex flex-col gap-3"><button onClick={retryDeviceVerification} disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}I’ve verified this device</button><button onClick={resendDeviceVerification} disabled={busy || !deviceChallenge} className="secondary-button">Resend verification email</button><button onClick={async () => { await clearAdminSession(); if (auth) await signOut(auth); setDevicePending(false); setNotice(""); }} className="text-xs font-semibold text-slate-500">Use another account</button></div></div> : <>
    <button type="button" onClick={googleSignIn} disabled={busy || !isFirebaseConfigured} className="secondary-button mt-7 w-full"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-emerald-950 shadow-sm">G</span>Continue with Google</button>
    <div className="my-5 flex items-center gap-3"><span className="h-px flex-1 bg-slate-200" /><span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">or use email</span><span className="h-px flex-1 bg-slate-200" /></div>
    <form onSubmit={submit} className="space-y-5"><label><span className="label">Administrator email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="username" required autoFocus /></label><label><span className="label">Password</span><span className="relative block"><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field !pr-12" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-slate-400" aria-label="Toggle password visibility">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label><div className="flex justify-end"><button type="button" onClick={resetPassword} disabled={busy} className="inline-flex min-h-11 items-center text-[13px] font-bold text-emerald-800 dark:text-champagne">Forgot password?</button></div><button disabled={busy} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <LockKeyhole size={16} />}Sign in securely</button></form>
    <div className="mt-6 rounded-[18px] border p-4 text-[13px] leading-6 text-slate-500">For your protection, repeated failed attempts are rate-limited by Firebase. Password recovery is handled through Firebase’s verified email flow.</div>
    </>}
  </div></section></div>;
}
