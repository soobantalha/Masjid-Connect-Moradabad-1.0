"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import { ArrowLeft, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { authErrorMessage, clearAdminSession, sendAccountEmailVerification, sendAdminEmailLink, sendPasswordReset, signInWithGoogle } from "@/lib/auth-client";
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
  const [accountVerificationEmail, setAccountVerificationEmail] = useState("");
  const [passwordConfirmationRequired, setPasswordConfirmationRequired] = useState(false);
  const [quotaNoticeVisible, setQuotaNoticeVisible] = useState(false);
  const [emailVerificationRequired, setEmailVerificationRequired] = useState(false);
  const [serverConfig, setServerConfig] = useState<{ configured?: boolean; error?: string | null; projectId?: string | null } | null>(null);
  const [publicMissing, setPublicMissing] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void fetch("/api/admin/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((config) => {
        if (!active) return;
        const required = config.adminEmailVerificationRequired === true;
        setEmailVerificationRequired(required);
        if (config.adminConfig && typeof config.adminConfig === "object") {
          setServerConfig(config.adminConfig as { configured?: boolean; error?: string | null; projectId?: string | null });
        }
        if (Array.isArray(config.publicConfig?.missing)) {
          setPublicMissing(config.publicConfig.missing.filter((value: unknown): value is string => typeof value === "string"));
        }
        const params = new URLSearchParams(window.location.search);
        if (params.has("denied")) setError("This account does not have active administrator or team access.");
        if (!required) {
          try { window.localStorage.removeItem("mcm-admin-pending-challenge"); } catch { /* Ignore storage restrictions. */ }
          return;
        }
        if (params.has("deviceVerified")) setNotice("Email verified. Enter your administrator password to complete secure sign-in.");
        const verifiedChallenge = params.get("verifiedChallenge");
        if (verifiedChallenge && /^[a-f0-9]{48}$/.test(verifiedChallenge)) {
          try { window.localStorage.removeItem("mcm-admin-pending-challenge"); } catch { /* Ignore storage restrictions. */ }
          setDeviceChallenge(verifiedChallenge);
          setDevicePending(true);
          setPasswordConfirmationRequired(true);
          setNotice("Email verified. Enter your administrator password to complete secure sign-in.");
          return;
        }
        try {
          const saved = JSON.parse(window.localStorage.getItem("mcm-admin-pending-challenge") ?? "{}") as { email?: unknown; challenge?: unknown };
          if (typeof saved.email === "string" && typeof saved.challenge === "string" && /^[a-f0-9]{48}$/.test(saved.challenge)) {
            setDeviceEmail(saved.email);
            setDeviceChallenge(saved.challenge);
            setDevicePending(true);
            setNotice("Continue your existing secure email verification. No new email will be sent automatically.");
          }
        } catch { /* Ignore unavailable or malformed browser storage. */ }
      })
      .catch(() => {
        // Password sign-in remains available if the optional configuration
        // endpoint cannot be reached; the server still enforces the switch.
      });
    return () => { active = false; };
  }, []);

  async function startAdminSession(
    user: import("firebase/auth").User,
    sendVerification: boolean,
    verifiedChallenge?: string,
  ) {
    // Never leave an older admin cookie usable while email verification is pending.
    await clearAdminSession();
    const response = await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken: await user.getIdToken(true),
        deviceId: adminDeviceId(),
        ...(!verifiedChallenge && deviceChallenge ? { pendingChallengeId: deviceChallenge } : {}),
        ...(verifiedChallenge ? { loginChallengeId: verifiedChallenge, confirmationPassword: password } : {}),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 403 && result.accountEmailVerificationRequired) {
      const destination = typeof result.email === "string" && result.email ? result.email : user.email ?? "";
      setAccountVerificationEmail(destination);
      setDevicePending(false);
      setPasswordConfirmationRequired(false);
      setNotice("Your Firebase administrator email is not verified yet. Send the account verification email, open it, then sign in again.");
      return false;
    }
    if (response.status === 403 && result.passwordConfirmationRequired) {
      setDevicePending(true);
      setPasswordConfirmationRequired(true);
      setNotice("Email verified. Confirm your administrator password to open the secure workspace.");
      return false;
    }
    if (response.status === 403 && result.deviceVerificationRequired && typeof result.verificationId === "string") {
      setDevicePending(true);
      const destination = typeof result.email === "string" ? result.email : user.email ?? "";
      setDeviceEmail(destination);
      setDeviceChallenge(result.verificationId);
      setAccountVerificationEmail("");
      try {
        window.localStorage.setItem("mcm-admin-pending-challenge", JSON.stringify({ email: destination, challenge: result.verificationId }));
      } catch { /* The in-memory challenge remains usable. */ }
      if (result.challengeStatus === "verified") {
        setPasswordConfirmationRequired(true);
        setNotice("Email already verified. Confirm your password to open the secure workspace; no new email is needed.");
      } else if (sendVerification && !result.reusedPendingChallenge) {
        try {
          await sendAdminEmailLink(destination, result.verificationId);
          setNotice(`Password accepted. We sent a secure sign-in link to ${destination}. Verify this new browser/device once; later sign-ins here will use your password only.`);
        } catch (cause) {
          const message = authErrorMessage(cause, "The verification email could not be sent.");
          setError(message);
          if (/quota/i.test(message)) setQuotaNoticeVisible(true);
          setNotice("Password accepted. The secure sign-in email still needs to be sent.");
        }
      } else {
        setPasswordConfirmationRequired(false);
        setNotice("Use the secure email link already sent to your administrator inbox. No new email has been sent.");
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

  function retryDeviceVerification() {
    if (!deviceChallenge) {
      setError("Your sign-in session ended. Sign in again to request a new email link.");
      return;
    }
    // The server verifies the single-use mailbox challenge before it issues a
    // session. Re-enter the password here; this also restores the password
    // sign-in provider after the email-link step on another tab/device.
    setError("");
    setPassword("");
    setPasswordConfirmationRequired(true);
    setNotice("If you opened the email link, enter your administrator password now. The server will check both factors.");
  }

  async function resendDeviceVerification() {
    if (!deviceEmail || !deviceChallenge) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await sendAdminEmailLink(deviceEmail, deviceChallenge);
      setNotice(`A fresh secure sign-in link was sent to ${deviceEmail}. Open it to verify your mailbox.`);
    } catch (cause) {
      const message = authErrorMessage(cause, "The verification email could not be sent.");
      setError(message);
      if (/quota/i.test(message)) setQuotaNoticeVisible(true);
    } finally {
      setBusy(false);
    }
  }

  async function sendAccountVerification() {
    const destination = accountVerificationEmail || email.trim();
    if (!destination) return setError("Enter the administrator email address first.");
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await sendAccountEmailVerification(destination);
      setNotice(result === "already-verified"
        ? "This account is already email-verified. Sign in again to continue."
        : `Account verification email sent to ${destination}. Open it, verify the account, then sign in again.`);
    } catch (cause) {
      const message = authErrorMessage(cause, "The account verification email could not be sent.");
      setError(message);
      if (/quota/i.test(message)) setQuotaNoticeVisible(true);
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

  return <div className="grid min-h-screen max-w-full overflow-x-clip bg-[#071915] text-white lg:grid-cols-[1.05fr_.95fr]"><section className="geo-pattern relative hidden flex-col justify-between p-12 lg:flex"><div><Logo /></div><div className="max-w-xl"><div className="inline-flex items-center gap-2 rounded-full border border-champagne/20 bg-champagne/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-champagne"><ShieldCheck size={13} />Restricted administration</div><h1 className="mt-7 font-display text-5xl font-bold leading-[1.08] tracking-[-.05em]">Govern the network with clarity and accountability.</h1><p className="mt-6 text-base leading-8 text-white/50">Mosque verification, prayer monitoring, events, notifications, reporting and security — in one restricted workspace.</p></div><p className="text-xs text-white/30">Authorised Masjid Connect administrators only.</p></section><section className="flex min-w-0 max-w-full items-center justify-center overflow-x-clip bg-[#f5f6f3] px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-ink dark:bg-[#0b241e] dark:text-white sm:p-10"><div className="w-full min-w-0 max-w-md"><div className="mb-8 lg:hidden"><Logo /></div><Link href="/" className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={14} />Return to public website</Link><div className="mt-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><LockKeyhole size={20} /></div><p className="eyebrow mt-7">Restricted access</p><h2 className="mt-2 font-display text-[34px] font-bold leading-[1.1] tracking-[-.045em]">Admin team sign in</h2><p className="mt-3 text-[15px] leading-7 text-slate-500">Super Admin and invited team members can sign in with email and password. The server checks the owner role or active team membership and assigned permissions.</p>
    {!isFirebaseConfigured && <div className="mt-6 flex gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>Firebase is not configured. Add the required public Firebase environment values and redeploy to enable administrator authentication.{publicMissing.length > 0 && <> Missing: <b>{publicMissing.join(", ")}</b>.</>}</p></div>}
    {serverConfig?.configured === false && <div className="mt-5 flex min-w-0 max-w-full gap-2 overflow-hidden rounded-xl border border-amber-500/25 bg-amber-50 p-3 text-xs leading-5 text-amber-950"><CircleAlert size={15} className="mt-0.5 shrink-0" /><span className="min-w-0 break-words"><b>Firebase server connection is not configured.</b> {serverConfig.error ?? "Add the server Firebase Admin credentials and redeploy."}</span></div>}
    {error && <div className="mt-5 flex min-w-0 max-w-full gap-2 overflow-hidden rounded-xl border border-rose-500/20 bg-rose-50 p-3 text-xs leading-5 text-rose-800"><CircleAlert size={15} className="mt-0.5 shrink-0" /><span className="min-w-0 break-words">{error}</span></div>}
    {notice && <div className="mt-5 min-w-0 max-w-full break-words rounded-xl border border-emerald-600/20 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</div>}
    {emailVerificationRequired && quotaNoticeVisible && <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-50 p-4 text-xs leading-6 text-amber-950"><b>Firebase email quota exhausted.</b><br />Do not keep pressing Resend. On the free Spark plan, Firebase allows only <b>5 email-link sign-in emails per project each day</b>. Use an already-delivered link below, wait for the daily reset, or upgrade this Firebase project to Blaze for up to 25,000 email-link emails/day. Your existing challenge is preserved in this browser.</div>}
    {accountVerificationEmail && !devicePending && <div className="mt-7 min-w-0 max-w-full overflow-hidden rounded-[26px] border border-amber-500/25 bg-amber-50 p-5"><p className="text-sm font-bold text-amber-950">Verify the administrator account email</p><p className="mt-2 break-words text-xs leading-6 text-amber-900">Firebase has not verified <b className="break-all">{accountVerificationEmail}</b> yet. Send the account verification email, open it, then sign in again to receive the secure sign-in link.</p><button type="button" onClick={sendAccountVerification} disabled={busy} className="primary-button mt-4 w-full">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}Send account verification email</button></div>}
    {devicePending ? <div className="mt-7 min-w-0 max-w-full overflow-hidden rounded-[26px] border border-champagne/30 bg-champagne/10 p-5"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-950 text-champagne"><ShieldCheck size={20} /></span><div><p className="text-sm font-bold">{passwordConfirmationRequired ? "Complete verified sign-in" : "Verify this new device"}</p><p className="mt-1 min-w-0 break-all text-xs text-slate-500">{deviceEmail || email}</p></div></div><p className="mt-4 text-xs leading-6 text-slate-600">{passwordConfirmationRequired ? "Your email step is complete. Enter the administrator email and password again; the server verifies both before trusting this device." : "This is the first Super Admin login on this browser/device. Verify your email once to trust this device; later password sign-ins on it will not ask for email again."}</p>{passwordConfirmationRequired && <div className="mt-4 space-y-3"><label><span className="label">Administrator email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field min-w-0 max-w-full" autoComplete="username" required /></label><label><span className="label">Password</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="field min-w-0 max-w-full" autoComplete="current-password" required /></label><button onClick={async () => {
      if (!auth) return setError("Firebase Authentication is not configured.");
      setBusy(true); setError("");
      try {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        const complete = await startAdminSession(credential.user, false, deviceChallenge);
        if (complete) {
          window.localStorage.removeItem("mcm-admin-pending-challenge");
          router.replace("/admin");
          router.refresh();
        }
      } catch (cause) { setError(authErrorMessage(cause, "Secure sign-in could not be completed.")); }
      finally { setBusy(false); }
    }} disabled={busy || !email || !password} className="primary-button w-full">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <LockKeyhole size={16} />}Open secure workspace</button></div>}<div className="mt-5 flex flex-col gap-3">{!passwordConfirmationRequired && <button onClick={retryDeviceVerification} disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}I’ve opened the email link</button>}{!passwordConfirmationRequired && <button onClick={resendDeviceVerification} disabled={busy || !deviceChallenge || quotaNoticeVisible} className="secondary-button">Resend verification email</button>}<button onClick={async () => { await clearAdminSession(); if (auth) await signOut(auth); setDevicePending(false); setPasswordConfirmationRequired(false); setNotice(""); }} className="text-xs font-semibold text-slate-500">Use another account</button></div></div> : <>
    <button type="button" onClick={googleSignIn} disabled={busy || !isFirebaseConfigured} className="secondary-button mt-7 w-full"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-emerald-950 shadow-sm">G</span>Continue with Google</button>
    <div className="my-5 flex items-center gap-3"><span className="h-px flex-1 bg-slate-200" /><span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">or use email</span><span className="h-px flex-1 bg-slate-200" /></div>
    <form onSubmit={submit} className="space-y-5"><label><span className="label">Administrator email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field min-w-0 max-w-full" autoComplete="username" required autoFocus /></label><label><span className="label">Password</span><span className="relative block"><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field min-w-0 max-w-full !pr-12" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-slate-400" aria-label="Toggle password visibility">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label><div className="flex justify-end"><button type="button" onClick={resetPassword} disabled={busy} className="inline-flex min-h-11 items-center text-[13px] font-bold text-emerald-800 dark:text-champagne">Forgot password?</button></div><button disabled={busy} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <LockKeyhole size={16} />}Sign in securely</button></form>
    <div className="mt-6 rounded-[18px] border p-4 text-[13px] leading-6 text-slate-500">For your protection, repeated failed attempts are rate-limited by Firebase. Password recovery is handled through Firebase’s verified email flow.</div>
    </>}
  </div></section></div>;
}
