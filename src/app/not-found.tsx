import { MapPin } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-shell flex min-h-[65vh] items-center justify-center py-16">
      <div className="solid-card max-w-lg rounded-[30px] p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-950 text-champagne"><MapPin size={23} /></div>
        <p className="eyebrow mt-6">404 · Page not found</p>
        <h1 className="mt-3 font-display text-3xl font-bold">This page is not available.</h1>
        <p className="mt-4 text-sm leading-7 text-slate-500">The address may be outdated, or the mosque record may no longer be publicly available.</p>
        <Link href="/mosques" className="primary-button mt-7">Browse verified mosques</Link>
      </div>
    </div>
  );
}
