"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Lock, User, ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { LavenderScene3D } from "@/components/LavenderScene3D";

export default function LoginPage() {
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [optimisticStage, setOptimisticStage] = useState<"" | "verifying" | "entering">("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setOptimisticStage("verifying");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId, password }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Invalid User ID or Password");
        setOptimisticStage("");
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.accounts) && typeof window !== "undefined") {
        localStorage.setItem("nexton_accounts_cache", JSON.stringify(data.accounts));
      }
      setOptimisticStage("entering");
      router.replace("/");
    } catch {
      setError("Network error while signing in. Please try again.");
      setOptimisticStage("");
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center lg:justify-end p-4 sm:p-8 lg:pr-20 overflow-hidden">
      <LavenderScene3D />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="w-full max-w-lg"
      >
        <div className="relative rounded-[2rem] bg-white/35 backdrop-blur-2xl border border-white/65 ring-1 ring-white/40 shadow-[0_28px_70px_-15px_rgba(76,29,149,0.32)] p-9 sm:p-11 space-y-7 overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/40 to-transparent" />

          <div className="relative flex flex-col items-center text-center">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-[#6d28d9] via-[#7c3aed] to-[#a78bfa] text-white flex items-center justify-center shadow-xl shadow-violet-600/35 ring-2 ring-white/60 mb-4">
              <Sparkles className="h-8 w-8" />
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-violet-900 bg-white/65 backdrop-blur-md border border-white/70 px-3.5 py-1 rounded-full mb-2.5 shadow-xs">
              Protected Workspace
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 drop-shadow-xs">
              Nexton P&amp;L
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-700 mt-1.5">
              Sign in with your User ID &amp; Password to access live Turso analytics
            </p>
          </div>

          <form onSubmit={handleSubmit} className="relative space-y-5">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-800 mb-2">
                User ID
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-violet-700 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Enter your User ID"
                  required
                  className="w-full rounded-2xl border border-white/75 bg-white/65 backdrop-blur-md pl-11 pr-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 outline-none focus:bg-white/90 focus:border-violet-500 focus:ring-2 focus:ring-violet-300/60 transition shadow-inner"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-800 mb-2">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-violet-700 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full rounded-2xl border border-white/75 bg-white/65 backdrop-blur-md pl-11 pr-11 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 outline-none focus:bg-white/90 focus:border-violet-500 focus:ring-2 focus:ring-violet-300/60 transition shadow-inner"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-slate-600 hover:text-violet-800 hover:bg-white/60 transition cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl bg-rose-50/90 backdrop-blur-md border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#8b5cf6] py-3.5 text-sm font-extrabold text-white shadow-xl shadow-violet-600/35 hover:opacity-95 hover:scale-[1.01] transition cursor-pointer disabled:opacity-80"
            >
              {optimisticStage === "entering"
                ? "Verified! Opening Workspace..."
                : optimisticStage === "verifying"
                  ? "Verifying & Preloading Accounts..."
                  : "Sign In to Workspace"}
              <ArrowRight className="h-4 w-4" />
            </button>

            {optimisticStage !== "" && (
              <div className="space-y-1.5 pt-1">
                <div className="h-1.5 w-full rounded-full bg-white/60 overflow-hidden">
                  <motion.div
                    initial={{ width: "20%" }}
                    animate={{ width: optimisticStage === "entering" ? "100%" : "68%" }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-violet-600 via-purple-500 to-emerald-400"
                  />
                </div>
                <p className="text-[11px] font-bold text-center text-violet-900">
                  {optimisticStage === "entering"
                    ? "Accounts synced! Launching Dashboard..."
                    : "Connecting to Mumbai Turso cluster..."}
                </p>
              </div>
            )}
          </form>

          <div className="relative flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 pt-2 border-t border-white/50">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <span>Session stays signed in until you click Logout</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
