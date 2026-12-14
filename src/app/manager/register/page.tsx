"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onAuthStateChanged, reload, signOut, type User } from "firebase/auth";
import { ArrowLeft, ArrowRight, BadgeCheck, Check, CheckCircle2, CircleAlert, Clock3, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { authErrorMessage, clearZimmedarSession, createEmailAccount, fetchZimmedarAccount, resendEmailVerification, signInWithGoogle } from "@/lib/auth-client";
import { Logo } from "@/components/logo";
import { cn, normaliseIndianMobile } from "@/lib/utils";
import { LocationAssistant } from "@/components/location-assistant";
import { isGoogleMapsLink, isValidCoordinates } from "@/lib/location";

type Step = "details" | "verify-email" | "submitted";

interface RegistrationForm {
  fullName: string;
  email: string;
  password: string;
  mobile: string;
  mosqueName: string;
  mosqueAddress: string;
  locality: string;
  applicantRole: string;
  position: string;
  imamName: string;
  mutawalliName: string;
  maktabAvailable: boolean;
  maktabDetails: string;
  janazahAvailable: boolean;
  charpaiAvailable: boolean;
  charpaiCount: string;
  facilities: string;
  officialPhone: string;
  publicContactName: string;
  publicContactPhone: string;
  googleMapsUrl: string;
  latitude: string;
  longitude: string;
  declaration: boolean;
}

const initialForm: RegistrationForm = {
  fullName: "", email: "", password: "", mobile: "", mosqueName: "", mosqueAddress: "",
  locality: "", applicantRole: "", position: "", imamName: "", mutawalliName: "",
  maktabAvailable: false, maktabDetails: "", janazahAvailable: false,
  charpaiAvailable: false, charpaiCount: "", facilities: "", officialPhone: "", publicContactName: "", publicContactPhone: "", googleMapsUrl: "", latitude: "", longitude: "", declaration: false,
};

export default function ZimmedarRegistration() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("details");
  const [form, setForm] = useState<RegistrationForm>(initialForm);
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draftSaved, setDraftSaved] = useState(false);
  const [checking, setChecking] = useState(isFirebaseConfigured);
  const [existingRequest, setExistingRequest] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mcm-zimmedar-registration-draft");
      if (saved) setForm({ ...initialForm, ...JSON.parse(saved), password: "", declaration: false });
    } catch { /* local draft is optional */ }
  }, []);

  useEffect(() => {
    if (!auth || !db) { setChecking(false); return; }
    return onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) { setChecking(false); return; }
      try {
        await reload(currentUser);
        setForm((current) => ({ ...current, email: currentUser.email ?? current.email, fullName: currentUser.displayName || current.fullName }));
        const account = await fetchZimmedarAccount(currentUser);
        const profileStatus = typeof account.profile?.status === "string" ? account.profile.status : "";
        if (account.request || (profileStatus && profileStatus !== "pending")) setExistingRequest(true);
        else if (!currentUser.emailVerified) setStep("verify-email");
      } catch { /* the form remains available; submission will show a precise error */ }
      setChecking(false);
    });
  }, []);

  function update<K extends keyof RegistrationForm>(key: K, value: RegistrationForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDraftSaved(false);
    setError("");
  }

  function validate() {
    if (form.fullName.trim().length < 3) return "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return "Enter a valid email address.";
    if (!user && (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) return "Use at least 8 password characters with a letter and a number.";
    if (!normaliseIndianMobile(form.mobile)) return "Enter a valid 10-digit Indian mobile number.";
    if (form.mosqueName.trim().length < 3) return "Enter the mosque name.";
    if (form.mosqueAddress.trim().length < 10) return "Enter the complete mosque address.";
    if (form.locality.trim().length < 2) return "Enter the mosque locality.";
    if (form.googleMapsUrl.trim() && !isGoogleMapsLink(form.googleMapsUrl)) return "Use a valid HTTPS Google Maps share link for the mosque location.";
    if ((form.latitude.trim() && !form.longitude.trim()) || (!form.latitude.trim() && form.longitude.trim())) return "Enter both latitude and longitude, or leave both empty.";
    if (form.latitude.trim() && form.longitude.trim() && !isValidCoordinates(Number(form.latitude), Number(form.longitude))) return "Enter valid mosque coordinates.";
    for (const [label, value] of [["Official public mosque contact", form.publicContactPhone]] as const) {
      if (value.trim() && !/^[+\d][\d\s()+/-]{6,29}$/.test(value.trim())) return `Enter a valid ${label.toLowerCase()} number or leave it blank.`;
    }
    if (form.applicantRole.trim().length < 2) return "Select who is submitting this request.";
    if (!form.declaration) return "Confirm the declaration before continuing.";
    return "";
  }

  function saveDraft(showMessage = true) {
    const { password: _password, declaration: _declaration, ...safeDraft } = form;
    localStorage.setItem("mcm-zimmedar-registration-draft", JSON.stringify(safeDraft));
    if (showMessage) setDraftSaved(true);
  }

  async function submitRequest(currentUser: User) {
    await reload(currentUser);
    if (!currentUser.emailVerified || !currentUser.email) {
      setStep("verify-email");
      throw new Error("Verify your email before submitting the request.");
    }
    const response = await fetch("/api/manager/registration", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken: await currentUser.getIdToken(true),
        fullName: form.fullName.trim(),
        mobile: form.mobile,
        mosqueName: form.mosqueName.trim(),
        mosqueAddress: form.mosqueAddress.trim(),
        locality: form.locality.trim(),
        applicantRole: form.applicantRole.trim(),
        position: form.position.trim(),
        imamName: form.imamName.trim(),
        mutawalliName: form.mutawalliName.trim(),
        maktabAvailable: form.maktabAvailable,
        maktabDetails: form.maktabDetails.trim(),
        janazahAvailable: form.janazahAvailable,
        charpaiAvailable: form.charpaiAvailable,
        charpaiCount: form.charpaiAvailable && form.charpaiCount.trim() ? Number(form.charpaiCount) : 0,
        facilities: form.facilities.split(",").map((item) => item.trim()).filter(Boolean),
        officialPhone: form.officialPhone.trim(),
        publicContactName: form.publicContactName.trim(),
        publicContactPhone: form.publicContactPhone.trim(),
        googleMapsUrl: form.googleMapsUrl.trim() || undefined,
        latitude: form.latitude.trim() ? Number(form.latitude) : undefined,
        longitude: form.longitude.trim() ? Number(form.longitude) : undefined,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result.error === "string" ? result.error : "Your verification request could not be submitted.");
    }
    if (result.existing && result.status !== "pending") {
      setExistingRequest(true);
      throw new Error(`A verification request already exists with status “${String(result.status)}”. Sign in to view its status.`);
    }
    localStorage.removeItem("mcm-zimmedar-registration-draft");
    setExistingRequest(true);
    setStep("submitted");
  }

  async function submitDetails(event: React.FormEvent) {
    event.preventDefault();
    const validationError = validate();
    if (validationError) return setError(validationError);
    if (!auth || !db) return setError("Firebase is not configured.");
    setBusy(true); setError(""); setNotice("");
    try {
      if (user) {
        await submitRequest(user);
      } else {
        const created = await createEmailAccount(form.email, form.password, form.fullName);
        saveDraft(false);
        setUser(created);
        setStep("verify-email");
        setNotice(`We sent a verification link to ${created.email}. Verify it, then return here to submit your request.`);
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "Unable to create your account or submit the request."));
    } finally { setBusy(false); }
  }

  async function checkEmailAndSubmit() {
    const currentUser = auth?.currentUser;
    if (!currentUser) return setError("Your session has ended. Sign in again to continue.");
    setBusy(true); setError(""); setNotice("");
    try {
      await reload(currentUser);
      if (!currentUser.emailVerified) {
        setError("Your email is not verified yet. Open the verification link in your inbox, then try again.");
        return;
      }
      setUser(currentUser);
      await submitRequest(currentUser);
    } catch (cause) {
      setError(authErrorMessage(cause, "Unable to confirm your email or submit the request."));
    } finally { setBusy(false); }
  }

  async function resendVerification() {
    const currentUser = auth?.currentUser;
    if (!currentUser) return setError("Sign in again to resend the verification email.");
    setBusy(true); setError("");
    try {
      await resendEmailVerification(currentUser);
      setNotice("Verification email sent again. Check your inbox and spam folder.");
    } catch (cause) {
      setError(authErrorMessage(cause, "Unable to resend the verification email."));
    } finally { setBusy(false); }
  }

  async function googleRegistration() {
    if (!db) return setError("Firebase is not configured.");
    setBusy(true); setError(""); setNotice("");
    try {
      const googleUser = await signInWithGoogle();
      const account = await fetchZimmedarAccount(googleUser);
      const profileStatus = typeof account.profile?.status === "string" ? account.profile.status : "";
      if (account.request || (profileStatus && profileStatus !== "pending")) {
        router.push("/manager/login");
        return;
      }
      setUser(googleUser);
      setForm((current) => ({ ...current, email: googleUser.email ?? "", fullName: googleUser.displayName || current.fullName }));
      setStep(googleUser.emailVerified ? "details" : "verify-email");
      setNotice(googleUser.emailVerified ? "Google account connected. Complete the mosque details and declaration to submit your request." : "Verify your email before submitting the request.");
    } catch (cause) {
      setError(authErrorMessage(cause, "Google sign-in failed."));
    } finally { setBusy(false); }
  }

  async function logout() {
    await clearZimmedarSession();
    if (auth) await signOut(auth);
    setUser(null); setStep("details"); setExistingRequest(false); setError(""); setNotice("");
  }

  if (checking) return <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-[#071915]"><LoaderCircle className="animate-spin text-emerald-800" /></div>;

  return <div className="min-h-screen bg-[#f5f6f3] dark:bg-[#071915]"><header className="sticky top-0 z-30 border-b bg-white/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:bg-white/[.02]"><div className="page-shell flex min-h-[68px] items-center justify-between"><Logo /><Link href="/manager/login" className="inline-flex min-h-11 items-center text-[14px] font-bold text-emerald-800 dark:text-champagne">Already applied? Sign in</Link></div></header>
    <main className="page-shell grid gap-8 py-7 sm:py-10 lg:grid-cols-[360px_1fr] lg:py-14">
      <aside><Link href="/about" className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-slate-500 hover:text-emerald-800"><ArrowLeft size={14} />How verification works</Link><p className="eyebrow mt-8">Mosque Manager access</p><h1 className="mt-3 font-display text-[34px] font-bold leading-[1.1] sm:text-4xl tracking-[-.05em]">Serve your mosque with a verified account.</h1><p className="mt-4 text-[15px] leading-7 text-slate-500">Registration is reviewed manually. Email or Google verifies your account identity, while the Super Admin independently confirms your authority with the mosque committee.</p>
        <ol className="mt-8 space-y-1">{[{ title: "Your details", text: "Create an account and tell us about your mosque" }, { title: "Verify email", text: "Confirm your email address" }, { title: "Independent review", text: "We contact the mosque committee" }, { title: "Restricted access", text: "Manage only your assigned mosque" }].map((item, index) => { const active = (step === "details" && index === 0) || (step === "verify-email" && index === 1) || (step === "submitted" && index >= 2); const complete = (step === "verify-email" && index === 0) || (step === "submitted" && index < 2); return <li key={item.title} className="relative flex gap-4 pb-7"><span className={cn("absolute left-[17px] top-9 h-[calc(100%-28px)] w-px bg-emerald-950/10 dark:bg-white/10", index === 3 && "hidden")} /><span className={cn("relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-white text-xs font-bold dark:bg-emerald-950", active && "border-champagne bg-champagne/15 text-champagne-dark", complete && "border-emerald-700 bg-emerald-700 text-white")}>{complete ? <Check size={15} /> : index + 1}</span><div className="pt-1"><p className={cn("text-sm font-bold", !active && "text-slate-400")}>{item.title}</p><p className="mt-1 text-[13px] leading-5 text-slate-400">{item.text}</p></div></li>; })}</ol>
        <div className="rounded-2xl border bg-white/50 p-4 text-[13px] leading-6 text-slate-500 dark:bg-white/[.025]"><LockKeyhole size={15} className="mb-2 text-champagne-dark" />Your mobile number, email and private mosque official contact remain private. Only the contacts you explicitly mark as public are shown on your mosque page.</div>
      </aside>
      <section className="solid-card h-fit rounded-[26px] p-5 sm:p-8 lg:p-10">
        {!isFirebaseConfigured && <div className="mb-6 flex gap-3 rounded-2xl border border-amber-500/25 bg-amber-50 p-4 text-xs leading-5 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100"><CircleAlert size={17} className="mt-0.5 shrink-0" /><div><strong>Firebase Authentication is not configured.</strong> Add the required public Firebase environment values and redeploy before creating an account or submitting a verification request.</div></div>}
        {notice && <div className="mb-5 rounded-xl border border-emerald-600/20 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">{notice}</div>}
        {existingRequest && step !== "submitted" && <div className="mb-5 rounded-xl border border-amber-500/20 bg-amber-50 p-3 text-xs leading-5 text-amber-950">A verification request already exists for this account. <Link href="/manager/login" className="font-bold underline">Sign in to view its status</Link>.</div>}
        {step === "details" && <form onSubmit={submitDetails}>
          <div><p className="eyebrow">Account and mosque details</p><h2 className="mt-2 font-display text-[25px] font-bold">Request verified access</h2><p className="mt-2 text-[14px] text-slate-500">Fields marked * are required. Your email must be verified before the request is submitted.</p></div>
          {user ? <div className="mt-6 flex flex-col gap-3 rounded-2xl border bg-emerald-950/[.025] p-4 text-xs sm:flex-row sm:items-center sm:justify-between"><span className="flex items-center gap-2"><BadgeCheck size={16} className="text-emerald-700" />Signed in as <strong>{user.email}</strong></span><button type="button" onClick={logout} className="text-left font-bold text-slate-500 hover:text-rose-600">Use another account</button></div> : <div className="mt-6 rounded-2xl border bg-emerald-950/[.025] p-4"><button type="button" onClick={googleRegistration} disabled={busy || !isFirebaseConfigured} className="secondary-button w-full"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-emerald-950 shadow-sm">G</span>Continue with Google</button><div className="my-4 flex items-center gap-3"><span className="h-px flex-1 bg-slate-200" /><span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">or create an email account</span><span className="h-px flex-1 bg-slate-200" /></div><div className="grid gap-5 sm:grid-cols-2"><Field label="Email address *" type="email" value={form.email} onChange={(v) => update("email", v)} autoComplete="email" placeholder="you@example.com" /><Field label="Password *" type="password" value={form.password} onChange={(v) => update("password", v)} autoComplete="new-password" placeholder="8+ characters, letter and number" /></div></div>}
          <div className="mt-7 grid gap-5 sm:grid-cols-2">
            <Field label="Full name *" value={form.fullName} onChange={(v) => update("fullName", v)} autoComplete="name" placeholder="As used by the mosque committee" />
            <Field label="Your mobile number *" value={form.mobile} onChange={(v) => update("mobile", v)} autoComplete="tel" inputMode="tel" placeholder="Private contact number" />
            <SelectField label="Who is submitting this request? *" value={form.applicantRole} onChange={(v) => update("applicantRole", v)} options={["Imam", "Mutawalli", "Committee president", "Committee secretary", "Committee member", "Authorised representative", "Other"]} />
            <Field label="Position in mosque" value={form.position} onChange={(v) => update("position", v)} placeholder="Optional — e.g. Committee secretary" />
            <Field label="Private mosque official contact" value={form.officialPhone} onChange={(v) => update("officialPhone", v)} inputMode="tel" placeholder="Optional — used only for verification" />
            <div className="sm:col-span-2 rounded-2xl border border-champagne/35 bg-champagne/[.08] p-4 dark:bg-champagne/[.05]">
              <p className="text-[15px] font-bold">Official public contact</p>
              <p className="mt-1 text-[13px] leading-6 text-slate-500">Add one <strong>public contact person</strong> — for example the Imam, Muazzin or mosque office — so visitors and people outside Moradabad can contact the mosque. Leave private personal numbers blank.</p>
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <Field label="Official contact person (Imam / Muazzin / office)" value={form.publicContactName} onChange={(v) => update("publicContactName", v)} placeholder="e.g. Imam / Muazzin / Mosque Office" />
                <Field label="Public contact number" value={form.publicContactPhone} onChange={(v) => update("publicContactPhone", v)} inputMode="tel" placeholder="Shown to users" />
              </div>
            </div>
            <div className="sm:col-span-2"><Field label="Mosque name *" value={form.mosqueName} onChange={(v) => update("mosqueName", v)} placeholder="Full mosque name" /></div>
            <div className="sm:col-span-2"><Field label="Complete mosque address *" value={form.mosqueAddress} onChange={(v) => update("mosqueAddress", v)} placeholder="Street, landmark and area" /><div className="mt-5"><Field label="Locality *" value={form.locality} onChange={(v) => update("locality", v)} placeholder="e.g. Katghar" /></div></div>
            <div className="sm:col-span-2"><LocationAssistant idPrefix="registration-mosque" value={{ googleMapsUrl: form.googleMapsUrl, latitude: form.latitude, longitude: form.longitude }} onChange={(location) => { setForm((current) => ({ ...current, ...location })); setError(""); }} /></div>
            <div className="sm:col-span-2 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><p className="text-[15px] font-bold">Mosque leadership <span className="font-normal text-slate-400">(optional)</span></p><p className="mt-1 text-[13px] leading-6 text-slate-500">Leave either name blank if the mosque does not have that role or the information is unavailable.</p><div className="mt-4 grid gap-5 sm:grid-cols-2"><Field label="Imam name" value={form.imamName} onChange={(v) => update("imamName", v)} placeholder="Optional" /><Field label="Mutawalli name" value={form.mutawalliName} onChange={(v) => update("mutawalliName", v)} placeholder="Optional" /></div></div>
            <div className="sm:col-span-2 rounded-2xl border bg-emerald-950/[.025] p-4 dark:bg-white/[.025]"><p className="text-[15px] font-bold">Maktab, Janazah and facilities <span className="font-normal text-slate-400">(optional)</span></p><p className="mt-1 text-[13px] leading-6 text-slate-500">Record what is genuinely available. These details can be updated later by the verified Mosque Manager.</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="flex min-h-11 items-center gap-3 text-[14px] font-semibold"><input type="checkbox" checked={form.maktabAvailable} onChange={(e) => update("maktabAvailable", e.target.checked)} className="h-5 w-5 accent-emerald-900" />Maktab available</label><label className="flex min-h-11 items-center gap-3 text-[14px] font-semibold"><input type="checkbox" checked={form.janazahAvailable} onChange={(e) => update("janazahAvailable", e.target.checked)} className="h-5 w-5 accent-emerald-900" />Janazah facility available</label><label className="flex min-h-11 items-center gap-3 text-[14px] font-semibold"><input type="checkbox" checked={form.charpaiAvailable} onChange={(e) => update("charpaiAvailable", e.target.checked)} className="h-5 w-5 accent-emerald-900" />Charpai available</label>{form.charpaiAvailable && <Field label="Number of charpais" type="number" value={form.charpaiCount} onChange={(v) => update("charpaiCount", v)} placeholder="e.g. 4" />}{form.maktabAvailable && <div className="sm:col-span-2"><Field label="Maktab details" value={form.maktabDetails} onChange={(v) => update("maktabDetails", v)} placeholder="Timings, age group or contact (optional)" /></div>}<div className="sm:col-span-2"><Field label="Other facilities" value={form.facilities} onChange={(v) => update("facilities", v)} placeholder="Wudu area, Women’s prayer area, Parking (comma separated)" /></div></div></div>
          </div>
          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border bg-emerald-950/[.025] p-4 text-[14px] leading-6 text-slate-500 dark:bg-white/[.025]"><input type="checkbox" checked={form.declaration} onChange={(e) => update("declaration", e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-900" /><span>I confirm that the information is accurate and that I am authorised to request access on behalf of this mosque. I understand that email/Google verification alone does not prove mosque authority.</span></label>
          {error && <ErrorMessage message={error} />}<div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between"><button type="button" onClick={() => saveDraft()} className="secondary-button">Save local draft</button><button disabled={busy || existingRequest} className="primary-button">{busy ? <><LoaderCircle size={16} className="animate-spin" />Please wait…</> : <>{user ? "Submit verification request" : "Create account & verify email"}<ArrowRight size={16} /></>}</button></div>{draftSaved && <p className="mt-3 text-right text-[13px] text-emerald-700 dark:text-champagne">Draft saved only on this device. Your password was not saved.</p>}
        </form>}
        {step === "verify-email" && <div><button type="button" onClick={() => setStep("details")} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500"><ArrowLeft size={14} />Edit details</button><div className="mt-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-950 text-champagne"><Mail size={20} /></div><p className="eyebrow mt-6">Verify your account</p><h2 className="mt-2 font-display text-[25px] font-bold">Check your email inbox</h2><p className="mt-3 text-sm leading-7 text-slate-500">We sent a verification link to <strong>{user?.email ?? form.email}</strong>. Open that link, return here, and confirm. Your mosque request will only be submitted after email verification.</p>{error && <ErrorMessage message={error} />}<div className="mt-7 flex flex-col gap-3 sm:flex-row"><button onClick={checkEmailAndSubmit} disabled={busy} className="primary-button">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}I’ve verified my email</button><button onClick={resendVerification} disabled={busy} className="secondary-button">Resend email</button></div><p className="mt-5 text-[11px] leading-5 text-slate-400">No SMS or paid verification is used. If the email does not arrive, check spam or try another email account.</p></div>}
        {step === "submitted" && <div className="py-6 text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"><CheckCircle2 size={31} /></div><p className="eyebrow mt-7">Request received</p><h2 className="mt-2 font-display text-3xl font-bold">Your request is pending review.</h2><p className="mx-auto mt-4 max-w-md text-sm leading-7 text-slate-500">Your email is verified. The admin team will independently contact the mosque committee before making a decision. Email verification alone does not prove mosque authority.</p><div className="mx-auto mt-7 max-w-md rounded-2xl border bg-emerald-950/[.025] p-5 text-left dark:bg-white/[.025]"><div className="flex gap-3"><Clock3 size={17} className="mt-0.5 shrink-0 text-champagne-dark" /><div><p className="text-sm font-bold">What happens next?</p><p className="mt-1 text-xs leading-5 text-slate-500">We verify your role with the mosque committee. If approved, your account receives a unique Mosque ID and restricted access. If more evidence is needed, the request appears in your account status and review conversation when you sign in.</p></div></div></div>
          <Link href="/manager/login" className="primary-button mt-8">Sign in to view status<ArrowRight size={16} /></Link></div>}
      </section>
    </main>
  </div>;
}

function Field({ label, value, onChange, placeholder, autoComplete, inputMode, type = "text" }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; autoComplete?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]; type?: string }) {
  return <label><span className="label">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="field" placeholder={placeholder} autoComplete={autoComplete} inputMode={inputMode} /></label>;
}

function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return <label><span className="label">{label}</span><select value={value} onChange={(event) => onChange(event.target.value)} className="field" required><option value="">Select one…</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
}

function ErrorMessage({ message }: { message: string }) { return <div className="mt-5 flex gap-2 rounded-[16px] border border-rose-500/20 bg-rose-50 p-4 text-[14px] leading-6 text-rose-800 dark:bg-rose-400/10 dark:text-rose-200"><CircleAlert size={15} className="mt-0.5 shrink-0" />{message}</div>; }
