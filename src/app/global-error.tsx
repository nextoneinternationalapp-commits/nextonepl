"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f6f3ff] text-slate-900 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full rounded-3xl bg-white/90 backdrop-blur-xl p-8 text-center space-y-4 border border-violet-200 shadow-xl">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-extrabold text-xl">
            !
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Application Error
          </h1>
          <p className="text-xs text-slate-500">
            {error?.message || "A critical error occurred. Please reload."}
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              onClick={() => reset()}
              className="rounded-xl bg-[#7c3aed] text-white px-4 py-2 text-xs font-bold cursor-pointer hover:bg-[#6d28d9]"
            >
              Reload App
            </button>
            <a
              href="/"
              className="rounded-xl bg-slate-100 text-slate-700 px-4 py-2 text-xs font-bold hover:bg-slate-200"
            >
              Go Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
