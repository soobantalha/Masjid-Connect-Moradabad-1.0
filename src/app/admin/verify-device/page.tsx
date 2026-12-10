"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { reload } from "firebase/auth";
import { ArrowRight, BadgeCheck, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { adminDeviceId } from "@/lib/admin-device-client";

export default function AdminDeviceVerificationPage() {
  const router = useRouter();
  const [state, setState] = useState<"working" | "verified" | "error">("working");
  const [message, setMessage] = useState("Confirming your email verification…");

  useEffect(() => {
    let active = true;
    async function verify() {
      const challenge = new URLSearchParams(window.location.search).get("challenge") ?? "";
      if (!challenge) {
        if (active) { setState("error"); setMessage("The verification link is missing its device challenge."); }
        return;
      }
      if (!isFirebaseConfigured || !auth) {
        if (active) { setState("error"); setMessage("Firebase Authentication is not configured on this website."); }
        return;
      }
      try {
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user) {
          if (active) {
            setState("error");
            setMessage("Open this verification link in the same browser and on the same device where you started Super Admin sign-in.");
          }
          return;
        }
        await reload(user);
        const idToken = await user.getIdToken(true);
        const response = await fetch("/api/admin/device/verify", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken, challenge, deviceId: adminDeviceId() }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "This device could not be verified.");
        if (active) setMessage("Device verified. Opening the secure admin workspace…");

        const session = await fetch("/api/admin/session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: await user.getIdToken(true), deviceId: result.deviceId }),
        });
        if (!session.ok) throw new Error("Device verified. Return to the original sign-in tab and select “I’ve verified this device”.");
        if (!active) return;
        setState("verified");
        router.replace("/admin");
        router.refresh();
      } catch (error) {
        if (!active) return;
        setState("error");
        setMessage(error instanceof Error ? error.message : "The device-verification link could not be validated.");
      }
    }
    void verify();
    return () => { active = false; };
  }, [router]);

  return <main className="flex min-h-screen items-center justify-center bg-[#071915] px-5 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-white">
    <div className="w-full max-w-lg rounded-[32px] border border-white/10 bg-white/5 p-7 text-center shadow-2xl sm:p-10">
      <div className="flex justify-center"><Logo /></div>
      <span className="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-full bg-champagne/15 text-champagne">
        {state === "working" ? <LoaderCircle size={29} className="animate-spin" /> : state === "verified" ? <BadgeCheck size={30} /> : <CircleAlert size={30} />}
      </span>
      <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-champagne">Super Admin device security</p>
      <h1 className="mt-3 font-display text-[30px] font-bold tracking-[-.04em]">{state === "working" ? "Verifying this device" : state === "verified" ? "Device verified" : "Verification needed"}</h1>
      <p className="mx-auto mt-4 max-w-md text-[15px] leading-7 text-white/60">{message}</p>
      {state === "error" && <div className="mt-7 flex flex-col gap-3"><Link href="/admin/login" className="primary-button">Return to admin sign in<ArrowRight size={16} /></Link><p className="text-[11px] leading-5 text-white/40">If the email was opened on another device, return to the original sign-in tab and retry there.</p></div>}
      {state === "working" && <p className="mt-7 flex items-center justify-center gap-2 text-[11px] text-white/40"><ShieldCheck size={13} />The server checks this device before issuing a session.</p>}
    </div>
  </main>;
}
