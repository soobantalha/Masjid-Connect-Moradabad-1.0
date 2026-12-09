"use client";

import { RotateCcw } from "lucide-react";
import { useEffect } from "react";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Route rendering failed", error.digest ?? "unknown");
  }, [error]);

  return (
    <div className="page-shell flex min-h-[65vh] items-center justify-center py-16">
      <div className="solid-card max-w-lg rounded-[30px] p-8 text-center">
        <p className="eyebrow">Temporary problem</p>
        <h1 className="mt-3 font-display text-3xl font-bold">We could not load this page.</h1>
        <p className="mt-4 text-sm leading-7 text-slate-500">
          Your saved preferences are safe. Try again, or return to the mosque directory.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button onClick={reset} className="primary-button"><RotateCcw size={16} />Try again</button>
          <a href="/mosques" className="secondary-button">Mosque directory</a>
        </div>
      </div>
    </div>
  );
}
