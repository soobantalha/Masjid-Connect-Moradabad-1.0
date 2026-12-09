"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onAuthStateChanged, reload, signOut, type User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, Clock3, Eye, EyeOff, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { authErrorMessage, clearZimmedarSession, establishZimmedarSession, sendPasswordReset, signInWithEmail, signInWithGoogle } from "@/lib/auth-client";
import { Logo } from "@/components/logo";

type AccountStatus = {
  status?: string;
  displayName?: string;
  mosqueId?: string;
  rejectionReason?: string;
  email?: string;
} | null;

export default function ZimmedarLogin() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [account, setAccount] = useState<AccountStatus>(null);
  const [checking, setChecking] = useState(isFirebaseConfigured);

  useEffect(() => {
    if (!auth || !db) { setChecking(false); return; }
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { setAccount(null); setChecking(false); return; }
      try {
        await reload(user);
        setAccount(await resolveAccount(user));
      } catch {
        setAccount({ status: "error", email: user.email ?? "" });
      }
      setChecking(false);
    });
  }, []);

  async function resolveAccount(user: User): Promise<AccountStatus> {
    if (!db) return { status: "error", email: user.email ?? "" };
    const profile = await getDoc(doc(db, "users", user.uid));
    if (profile.exists()) return profile.data() as AccountStatus;
    const request = await getDoc(doc(db, "zimmedar_requests", user.uid));
    if (request.exists()) return request.data() as AccountStatus;
    return { status: user.emailVerified ? "not-found" : "email-unverified", email: user.email ?? "" };
  }

  async function recordLogin(uid: string, method: "password" | "google") {
    if (!db) return;
    try {
      await setDoc(doc(db, "login_history", `${uid}_${Date.now()}`), { userId: uid, method, platform: "web", createdAt: serverTimestamp() });
    } catch { /* login must not fail if optional history is unavailable */ }
  }

  async function finishSignIn(user: User, method: "password" | "google") {
    await recordLogin(user.uid, method);
    await reload(user);
    const resolved = await resolveAccount(user);
    setAccount(resolved);
    if (resolved?.status === "active" && resolved.mosqueId) await openDashboardForUser(user);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const user = await signInWithEmail(email, password);
      await finishSignIn(user, "password");
    } catch (cause) {
      setError(authErrorMessage(cause, "Unable to sign in."));
    } finally { setBusy(false); }
  }

  async function googleSignIn() {
    setBusy(true); setError(""); setNotice("");
    try {
      const user = await signInWithGoogle();
      await finishSignIn(user, "google");
    } catch (cause) {
      setError(authErrorMessage(cause, "Google sign-in failed."));
    } finally { setBusy(false); }
  }

  async function resetPassword(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim()) return setError("Enter your account email address.");
    setBusy(true); setError(""); setNotice("");
    try {
      await sendPasswordReset(email);
      setNotice("Password reset email sent. Check your inbox and spam folder.");
    } catch (cause) {
      if (typeof cause === "object" && cause && "code" in cause && cause.code === "auth/user-not-found") {
        setNotice("If an account exists for this email, a password reset link has been sent.");
      } else {
        setError(authErrorMessage(cause, "Unable to send the password reset email."));
      }
    } finally { setBusy(false); }
  }

  async function openDashboardForUser(user: User) {
    setBusy(true); setError("");
    try {
      await establishZimmedarSession(user);
      router.push("/zimmedar/dashboard");
      router.refresh();
    } catch (cause) {
      setError(authErrorMessage(cause, "Approved Zimmedar access could not be verified."));
    } finally { setBusy(false); }
  }

  async function openDashboard() {
    const currentUser = auth?.currentUser;
    if (!currentUser) return setError("Your session has ended. Sign in again.");
    await openDashboardForUser(currentUser);
  }

  async function logout() {
    await clearZimmedarSession();
    if (auth) await signOut(auth);
    setAccount(null); setMode("signin"); setPassword("");
  }

  if (checking) return <div className="flex min-h-screen items-center justify-center"><LoaderCircle className="animate-spin text-emerald-800" /></div>;

  return <div className="grid min-h-screen lg:grid-cols-[.9fr_1.1fr]"><section className="relative hidden overflow-hidden bg-emerald-950 p-12 text-white lg:flex lg:flex-col lg:justify-between"><div className="geo-pattern absolute inset-0" /><div className="relative"><Logo /><div className="mt-24 max-w-lg"><p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">Verified mosque management</p><h1 className="mt-5 font-display text-5xl font-bold leading-[1.08] tracking-[-.05em]">A simple portal for a meaningful responsibility.</h1><p className="mt-6 text-base leading-8 text-white/55">Publish your mosque’s timings, events and announcements through a restricted, auditable account.</p></div></div><div className="relative grid grid-cols-3 gap-3"><div className="rounded-2xl border border-white/10 bg-white/5 p-4"><ShieldCheck size={19} className="text-champagne" /><p className="mt-3 text-xs font-bold">Manual verification</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-4"><Mail size={19} className="text-champagne" /><p className="mt-3 text-xs font-bold">Email or Google</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-4"><Clock3 size={19} className="text-champagne" /><p className="mt-3 text-xs font-bold">Every change logged</p></div></div></section>
    <section className="flex items-center justify-center p-5 sm:p-10"><div className="w-full max-w-md"><div className="mb-10 flex items-center justify-between lg:hidden"><Logo /><Link href="/" className="text-xs font-bold text-emerald-800 dark:text-champagne">Visitor app</Link></div><Link href="/" className="mb-8 hidden items-center gap-2 text-xs font-semibold text-slate-500 hover:text-emerald-800 lg:inline-flex"><ArrowLeft size={14} />Back to visitor app</Link>
      {account && error && <ErrorMessage message={error} />}{account ? <StatusPanel account={account} onSignOut={logout} onDashboard={openDashboard} busy={busy} /> : <><p className="eyebrow">Zimmedar portal</p><h2 className="mt-3 font-display text-4xl font-bold tracking-[-.045em]">{mode === "signin" ? "Welcome back" : "Reset your password"}</h2><p className="mt-3 text-sm leading-6 text-slate-500">{mode === "signin" ? "Sign in with your verified email/password or Google account." : "Enter your account email and Firebase will send a secure password-reset link."}</p>
        {!isFirebaseConfigured && <div className="mt-6 flex gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>Firebase Authentication is not configured. This preview cannot sign in. The dashboard is available in clearly labelled preview mode for design review only.</p></div>}
        {notice && <div className="mt-5 rounded-xl border border-emerald-600/20 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</div>}
        {mode === "signin" ? <><form onSubmit={submit} className="mt-8 space-y-5"><label><span className="label">Email address</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="email" placeholder="you@example.com" required autoFocus /></label><label><span className="label">Password</span><span className="relative block"><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field !pr-12" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400" aria-label="Toggle password visibility">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label><div className="flex justify-end"><button type="button" onClick={() => { setMode("reset"); setError(""); setNotice(""); }} className="text-xs font-bold text-emerald-800 dark:text-champagne">Forgot password?</button></div>{error && <ErrorMessage message={error} />}<button disabled={busy || !email || !password} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <>Sign in securely<ArrowRight size={16} /></>}</button></form>
          <div className="my-5 flex items-center gap-3"><span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /><span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">or</span><span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /></div>
          <button type="button" onClick={googleSignIn} disabled={busy || !isFirebaseConfigured} className="secondary-button w-full"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-emerald-950 shadow-sm">G</span>Continue with Google</button></> : <form onSubmit={resetPassword} className="mt-8"><button type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }} className="mb-5 text-xs font-semibold text-slate-500">← Back to sign in</button><label className="label">Email address</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="email" placeholder="you@example.com" required autoFocus />{error && <ErrorMessage message={error} />}<button disabled={busy || !email} className="primary-button mt-5 w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <>Send reset link<ArrowRight size={16} /></>}</button></form>}
        <div className="mt-8 rounded-2xl border bg-white/50 p-4 text-xs leading-5 text-slate-500 dark:bg-white/[.025]">New to Masjid Connect? <Link href="/zimmedar/register" className="font-bold text-emerald-800 dark:text-champagne">Request Zimmedar verification →</Link></div>{!isFirebaseConfigured && <Link href="/zimmedar/dashboard" className="secondary-button mt-3 w-full">Open design preview</Link>}</>}
    </div></section>
  </div>;
}

function StatusPanel({ account, onSignOut, onDashboard, busy }: { account: NonNullable<AccountStatus>; onSignOut: () => void; onDashboard: () => void; busy: boolean }) {
  const status = account.status ?? "pending";
  const active = status === "active";
  const blocked = status === "suspended" || status === "revoked" || status === "rejected";
  const incomplete = status === "not-found" || status === "email-unverified";
  const title = status === "email-unverified" ? "Verify your email" : status === "not-found" ? "Complete registration" : status.replaceAll("-", " ");
  return <div className="text-center"><div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${blocked || status === "error" ? "bg-rose-100 text-rose-700" : active ? "bg-emerald-100 text-emerald-800" : "bg-champagne/20 text-champagne-dark"}`}>{active ? <CheckCircle2 size={30} /> : blocked || status === "error" ? <CircleAlert size={30} /> : <Clock3 size={30} />}</div><p className="eyebrow mt-7">Account status</p><h2 className="mt-2 font-display text-3xl font-bold capitalize">{title}</h2><p className="mt-3 text-sm leading-7 text-slate-500">{active ? "Your mosque account is active and ready to manage." : blocked ? `Access is ${status}. Contact Sooban Talha Technologies if you believe this needs review.` : status === "email-unverified" ? `Verify ${account.email ?? "your email"} before submitting your mosque verification request.` : status === "not-found" ? "Your sign-in works. Complete the applicant and mosque details to request independent verification." : status === "error" ? "We could not load your account status. Sign out and try again." : "Your request is under independent review. The Super Admin will contact the mosque committee before approving access."}</p>{account.rejectionReason && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{account.rejectionReason}</p>}<div className="mt-7 flex flex-col gap-3">{active && <button onClick={onDashboard} disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowRight size={16} />}Open Zimmedar dashboard</button>}{incomplete && <Link href="/zimmedar/register" className="primary-button">Continue registration<ArrowRight size={16} /></Link>}<button onClick={onSignOut} className="secondary-button">Sign out</button></div></div>;
}

function ErrorMessage({ message }: { message: string }) { return <div className="mt-4 flex gap-2 rounded-xl border border-rose-500/20 bg-rose-50 p-3 text-xs leading-5 text-rose-800 dark:bg-rose-400/10 dark:text-rose-200"><CircleAlert size={15} className="mt-0.5 shrink-0" />{message}</div>; }
