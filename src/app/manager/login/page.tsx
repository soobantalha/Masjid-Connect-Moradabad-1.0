"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, reload, signOut, type User } from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, Clock3, Eye, EyeOff, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { authErrorMessage, clearZimmedarSession, establishZimmedarSession, fetchZimmedarAccount, sendPasswordReset, signInWithEmail, signInWithGoogle } from "@/lib/auth-client";
import { Logo } from "@/components/logo";
import { selectAccountStatus, type AccountStatus } from "@/lib/account-status";
import { cn } from "@/lib/utils";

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
    try {
      const account = await fetchZimmedarAccount(user);
      return selectAccountStatus({
        profile: account.profile,
        request: account.request,
        emailVerified: user.emailVerified,
        email: user.email ?? "",
      });
    } catch {
      return { status: "error", email: user.email ?? "" };
    }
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
      router.push("/manager/dashboard");
      router.refresh();
    } catch (cause) {
      setError(authErrorMessage(cause, "Approved Mosque Manager access could not be verified."));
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

  return <div className="grid min-h-screen bg-[#f5f6f3] dark:bg-[#061510] lg:grid-cols-[.9fr_1.1fr]"><section className="relative hidden overflow-hidden bg-emerald-950 p-12 text-white lg:flex lg:flex-col lg:justify-between"><div className="geo-pattern absolute inset-0" /><div className="relative"><Logo /><div className="mt-24 max-w-lg"><p className="text-[11px] font-bold uppercase tracking-[.2em] text-champagne">Verified mosque management</p><h1 className="mt-5 font-display text-5xl font-bold leading-[1.08] tracking-[-.05em]">A simple portal for a meaningful responsibility.</h1><p className="mt-6 text-base leading-8 text-white/55">Publish your mosque’s timings, events and announcements through a restricted, auditable account.</p></div></div><div className="relative grid grid-cols-3 gap-3"><div className="rounded-2xl border border-white/10 bg-white/5 p-4"><ShieldCheck size={19} className="text-champagne" /><p className="mt-3 text-xs font-bold">Manual verification</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-4"><Mail size={19} className="text-champagne" /><p className="mt-3 text-xs font-bold">Email or Google</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-4"><Clock3 size={19} className="text-champagne" /><p className="mt-3 text-xs font-bold">Every change logged</p></div></div></section>
    <section className="flex items-center justify-center px-5 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:p-10"><div className="w-full max-w-md"><div className="mb-8 flex min-h-[52px] items-center justify-between lg:hidden"><Logo /><Link href="/" className="inline-flex min-h-11 items-center text-[14px] font-bold text-emerald-800 dark:text-champagne">Visitor app</Link></div><Link href="/" className="mb-8 hidden items-center gap-2 text-xs font-semibold text-slate-500 hover:text-emerald-800 lg:inline-flex"><ArrowLeft size={14} />Back to visitor app</Link>
      {account && error && <ErrorMessage message={error} />}{account ? <StatusPanel account={account} onSignOut={logout} onDashboard={openDashboard} onStatusChange={(status) => setAccount((current) => current ? { ...current, status } : current)} busy={busy} /> : <><p className="eyebrow">Mosque Manager portal</p><h2 className="mt-3 font-display text-[34px] font-bold leading-[1.1] tracking-[-.045em]">{mode === "signin" ? "Welcome back" : "Reset your password"}</h2><p className="mt-3 text-[15px] leading-7 text-slate-500">{mode === "signin" ? "Sign in with your verified email/password or Google account." : "Enter your account email and Firebase will send a secure password-reset link."}</p>
        {!isFirebaseConfigured && <div className="mt-6 flex gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>Firebase Authentication is not configured. Add the required public Firebase environment values and redeploy to enable sign-in.</p></div>}
        {notice && <div className="mt-5 rounded-xl border border-emerald-600/20 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</div>}
        {mode === "signin" ? <><form onSubmit={submit} className="mt-7 space-y-5"><label><span className="label">Email address</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="email" placeholder="you@example.com" required autoFocus /></label><label><span className="label">Password</span><span className="relative block"><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field !pr-12" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-slate-400" aria-label="Toggle password visibility">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label><div className="flex justify-end"><button type="button" onClick={() => { setMode("reset"); setError(""); setNotice(""); }} className="inline-flex min-h-11 items-center text-[13px] font-bold text-emerald-800 dark:text-champagne">Forgot password?</button></div>{error && <ErrorMessage message={error} />}<button disabled={busy || !email || !password} className="primary-button w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <>Sign in securely<ArrowRight size={16} /></>}</button></form>
          <div className="my-5 flex items-center gap-3"><span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /><span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">or</span><span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /></div>
          <button type="button" onClick={googleSignIn} disabled={busy || !isFirebaseConfigured} className="secondary-button w-full"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-emerald-950 shadow-sm">G</span>Continue with Google</button></> : <form onSubmit={resetPassword} className="mt-8"><button type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }} className="mb-5 text-xs font-semibold text-slate-500">← Back to sign in</button><label className="label">Email address</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="email" placeholder="you@example.com" required autoFocus />{error && <ErrorMessage message={error} />}<button disabled={busy || !email} className="primary-button mt-5 w-full">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <>Send reset link<ArrowRight size={16} /></>}</button></form>}
        <div className="mt-8 rounded-[18px] border bg-white/50 p-4 text-[14px] leading-6 text-slate-500 dark:bg-white/[.025]">New to Masjid Connect? <Link href="/manager/register" className="font-bold text-emerald-800 dark:text-champagne">Request Mosque Manager verification →</Link></div></>}
    </div></section>
  </div>;
}

type ReviewMessage = {
  id: string;
  body: string;
  senderRole: "superAdmin" | "zimmedar";
  senderName?: string | null;
  senderEmail?: string | null;
  createdAt: string | null;
};

function ReviewThread({ status, onStatusChange }: { status: string; onStatusChange: (status: string) => void }) {
  const enabled = status === "pending" || status === "evidence-requested" || status === "rejected";
  const canReply = status === "pending" || status === "evidence-requested";
  const [messages, setMessages] = useState<ReviewMessage[]>([]);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadThread = useCallback(async () => {
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in again to view review messages.");
      const response = await fetch("/api/manager/review-thread", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "get", idToken: await user.getIdToken() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Review messages could not be loaded.");
      setMessages(Array.isArray(result.messages) ? result.messages : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review messages could not be loaded.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) void loadThread();
  }, [enabled, loadThread]);

  async function sendReply() {
    if (!auth || !reply.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in again to reply.");
      const response = await fetch("/api/manager/review-thread", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reply", idToken: await user.getIdToken(), message: reply.trim() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Your reply could not be sent.");
      setReply("");
      setNotice("Reply sent. Your request is back in the admin review queue.");
      if (typeof result.status === "string") onStatusChange(result.status);
      await loadThread();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your reply could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) return null;
  return <div className="mt-6 rounded-2xl border bg-emerald-950/[.025] p-4 text-left dark:bg-white/[.025]">
    <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold">Review conversation</h3><button type="button" onClick={() => void loadThread()} disabled={busy} className="text-[10px] font-bold text-emerald-800 disabled:opacity-50 dark:text-champagne">Refresh</button></div>
    {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs leading-5 text-rose-700">{error}</p>}
    {notice && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</p>}
    <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">{messages.length === 0 && !busy && <p className="text-xs text-slate-400">No messages yet.</p>}{messages.map((message) => <div key={message.id} className={cn("rounded-xl p-3 text-xs leading-5", message.senderRole === "superAdmin" ? "bg-emerald-950 text-white" : "border bg-white dark:bg-white/5")}><p className="text-[9px] font-bold uppercase tracking-wider opacity-60">{message.senderRole === "zimmedar" ? "You" : message.senderName ? `${message.senderName} · Admin team` : "Super Admin"}{message.createdAt ? ` · ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(message.createdAt))}` : ""}</p><p className="mt-1 whitespace-pre-wrap">{message.body}</p></div>)}</div>
    {canReply ? <><label className="mt-3 block"><span className="label">Your reply</span><textarea value={reply} onChange={(event) => setReply(event.target.value)} maxLength={2000} className="field min-h-24" placeholder="Reply to the admin team or explain the requested evidence." /></label>
    <button type="button" onClick={sendReply} disabled={busy || !reply.trim()} className="primary-button mt-3 !min-h-10 !px-4 !text-xs">{busy ? <LoaderCircle size={14} className="animate-spin" /> : null}Send reply</button></> : <p className="mt-3 rounded-xl border bg-white/60 p-3 text-xs leading-5 text-slate-500 dark:bg-white/[.025]">This request is no longer open for replies. Contact the Masjid Connect admin team if you need further assistance.</p>}
  </div>;
}

function StatusPanel({ account, onSignOut, onDashboard, onStatusChange, busy }: { account: NonNullable<AccountStatus>; onSignOut: () => void; onDashboard: () => void; onStatusChange: (status: string) => void; busy: boolean }) {
  const status = account.status ?? "pending";
  const active = status === "active";
  const blocked = status === "suspended" || status === "revoked" || status === "rejected";
  const incomplete = status === "not-found" || status === "email-unverified";
  const reviewNote = account.reviewNote ?? account.rejectionReason;
  const title = status === "email-unverified" ? "Verify your email" : status === "not-found" ? "Complete registration" : status === "evidence-requested" ? "More evidence requested" : status.replaceAll("-", " ");
  return <div className="text-center"><div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${blocked || status === "error" ? "bg-rose-100 text-rose-700" : active ? "bg-emerald-100 text-emerald-800" : "bg-champagne/20 text-champagne-dark"}`}>{active ? <CheckCircle2 size={30} /> : blocked || status === "error" ? <CircleAlert size={30} /> : <Clock3 size={30} />}</div><p className="eyebrow mt-7">Account status</p><h2 className="mt-2 font-display text-3xl font-bold capitalize">{title}</h2><p className="mt-3 text-sm leading-7 text-slate-500">{active ? "Your mosque account is active and ready to manage." : blocked ? `Access is ${status}. Contact the Masjid Connect admin team if you believe this needs review.` : status === "evidence-requested" ? "The admin team needs additional confirmation. Read the review note below and reply in the review conversation. Your response returns the request to the review queue." : status === "email-unverified" ? `Verify ${account.email ?? "your email"} before submitting your mosque verification request.` : status === "not-found" ? "Your sign-in works. Complete the applicant and mosque details to request independent verification." : status === "error" ? "We could not load your account status. Sign out and try again." : "Your request is under independent review. The admin team will contact the mosque committee before approving access."}</p>{reviewNote && <div className={`mt-4 rounded-xl p-4 text-left text-xs leading-6 ${blocked ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-950"}`}><strong>{status === "evidence-requested" ? "Evidence requested" : "Review note"}:</strong> {reviewNote}</div>}
    <ReviewThread status={status} onStatusChange={onStatusChange} />
    <div className="mt-7 flex flex-col gap-3">{active && <button onClick={onDashboard} disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowRight size={16} />}Open manager dashboard</button>}{incomplete && <Link href="/manager/register" className="primary-button">Continue registration<ArrowRight size={16} /></Link>}<button onClick={onSignOut} className="secondary-button">Sign out</button></div></div>;
}

function ErrorMessage({ message }: { message: string }) { return <div className="mt-4 flex gap-2 rounded-xl border border-rose-500/20 bg-rose-50 p-3 text-xs leading-5 text-rose-800 dark:bg-rose-400/10 dark:text-rose-200"><CircleAlert size={15} className="mt-0.5 shrink-0" />{message}</div>; }
