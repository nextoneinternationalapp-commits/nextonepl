"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, LayoutDashboard } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Nexton P&L Error:", error);
  }, [error]);

  return (
    <div className="min-h-[70vh] w-full flex items-center justify-center p-6">
      <div className="glass-panel max-w-md w-full rounded-3xl p-8 text-center space-y-5 border border-rose-200/70 shadow-xl">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-extrabold text-slate-900">
            Something went wrong
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {error?.message ||
              "An unexpected error occurred while loading this page. Your Turso data is completely safe."}
          </p>
          {error?.digest && (
            <p className="text-[10px] font-mono text-slate-400 pt-1">
              Error ID: {error.digest}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-4 py-2 text-xs font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl glass-subtle px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 transition"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
