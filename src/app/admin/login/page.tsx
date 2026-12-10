"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import { ArrowLeft, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { authErrorMessage, clearAdminSession, sendPasswordReset, signInWithGoogle } from "@/lib/auth-client";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("denied")) setError("This account does not have active administrator or team access.");
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!auth) return setError("Firebase Authentication is not configured. Add the production environment values before administrator sign-in can operate.");
    setBusy(true); setError("");
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: await credential.user.getIdToken() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        await clearAdminSession();
        await signOut(auth);
        throw new Error(result.error || "Server-side administrator verification failed.");
      }
      router.replace("/admin");
      router.refresh();
    } catch (cause) { setError(authErrorMessage(cause, "Sign-in failed.")); } finally { setBusy(false); }
  }


  async function googleSignIn() {
    if (!auth) return setError("Firebase Authentication is not configured.");
    setBusy(true); setError(""); setNotice("");
    try {
      const user = await signInWithGoogle();
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: await user.getIdToken(true) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        await clearAdminSession();
        await signOut(auth);
        throw new Error(typeof result.error === "string" ? result.error : "This Google account is not in the admin team.");
      }
      router.replace("/admin");
      router.refresh();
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

  return <div className="grid min-h-screen bg-[#071915] text-white lg:grid-cols-[1.05fr_.95fr]"><section className="geo-pattern relative hidden flex-col justify-between p-12 lg:flex"><div><Logo /></div><div className="max-w-xl"><div className="inline-flex items-center gap-2 rounded-full border border-champagne/20 bg-champagne/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-champagne"><ShieldCheck size={13} />Private administration</div><h1 className="mt-7 font-display text-5xl font-bold leading-[1.08] tracking-[-.05em]">Govern the network with clarity and accountability.</h1><p className="mt-6 text-base leading-8 text-white/50">Mosque verification, prayer monitoring, events, notifications, reporting and security — in one restricted workspace.</p></div><p className="text-xs text-white/30">Authorised Sooban Talha Technologies personnel only.</p></section><section className="flex items-center justify-center bg-ivory p-5 text-ink dark:bg-[#0b241e] dark:text-white sm:p-10"><div className="w-full max-w-md"><div className="mb-10 lg:hidden"><Logo /></div><Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={14} />Return to public website</Link><div className="mt-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><LockKeyhole size={20} /></div><p className="eyebrow mt-7">Restricted access</p><h2 className="mt-2 font-display text-4xl font-bold tracking-[-.045em]">Admin team sign in</h2><p className="mt-3 text-sm leading-6 text-slate-500">Super Admin and invited team members can sign in with a verified email. The server checks the owner role or active team membership and assigned permissions.</p>
    {!isFirebaseConfigured && <div className="mt-6 flex gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>Firebase is not configured. Add the required public Firebase environment values and redeploy to enable administrator authentication.</p></div>}
    {error && <div className="mt-5 flex gap-2 rounded-xl border border-rose-500/20 bg-rose-50 p-3 text-xs leading-5 text-rose-800"><CircleAlert size={15} className="mt-0.5 shrink-0" />{error}</div>}
    {notice && <div className="mt-5 rounded-xl border border-emerald-600/20 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</div>}
    <button type="button" onClick={googleSignIn} disabled={busy || !isFirebaseConfigured} className="secondary-button mt-7 w-full"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-emerald-950 shadow-sm">G</span>Continue with Google</button>
    <div className="my-5 flex items-center gap-3"><span className="h-px flex-1 bg-slate-200" /><span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">or use email</span><span className="h-px flex-1 bg-slate-200" /></div>
    <form onSubmit={submit} className="space-y-5"><label><span className="label">Administrator email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="username" required autoFocus /></label><label><span className="label">Password</span><span className="relative block"><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field !pr-12" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400" aria-label="Toggle password visibility">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label><div className="flex justify-end"><button type="button" onClick={resetPassword} disabled={busy} className="text-xs font-bold text-emerald-800 dark:text-champagne">Forgot password?</button></div><button disabled={busy} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <LockKeyhole size={16} />}Sign in securely</button></form>
    <div className="mt-6 rounded-2xl border p-4 text-[11px] leading-5 text-slate-500">For your protection, repeated failed attempts are rate-limited by Firebase. Password recovery is handled through Firebase’s verified email flow.</div>
  </div></section></div>;
}
