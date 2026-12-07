import Link from "next/link";
import { Compass, LayoutDashboard } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-[70vh] w-full flex items-center justify-center p-6">
      <div className="glass-panel max-w-md w-full rounded-3xl p-8 text-center space-y-5 shadow-xl">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center">
          <Compass className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-violet-600">
            404 • Page Not Found
          </span>
          <h1 className="text-xl font-extrabold text-slate-900">
            This workspace route doesn&apos;t exist
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            The link may have moved or been mistyped. Jump back to your live
            Nexton P&amp;L dashboard.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-5 py-2.5 text-xs font-bold shadow-sm hover:opacity-95 transition"
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
