import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/logo";

export const metadata: Metadata = { title: "Offline", robots: { index: false, follow: false } };

export default function OfflinePage() {
  return <div className="page-shell flex min-h-[70vh] items-center justify-center py-16 text-center"><div className="max-w-md"><BrandMark size={80} /><p className="eyebrow mt-8">Offline mode</p><h1 className="mt-3 font-display text-4xl font-bold tracking-[-.04em]">Your saved mosque information is still available.</h1><p className="mt-4 text-sm leading-7 text-slate-500">Reconnect to refresh prayer times and announcements. Previously visited mosque profiles and their cached daily prayer times remain available where your browser permits local storage.</p><Link href="/mosques" className="primary-button mt-7">Open cached directory</Link></div></div>;
}
