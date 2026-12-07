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
    <div className="relative min-h-screen w-full flex items-center justify-center lg:justify-end p-4 lg:pr-24 overflow-hidden">
      <LavenderScene3D />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="w-full max-w-md"
      >
        <div className="rounded-3xl bg-white/80 backdrop-blur-2xl border border-white/90 shadow-2xl shadow-violet-900/15 p-8 space-y-6">
          <div className="flex flex-col items-center text-center">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-[#6d28d9] via-[#7c3aed] to-[#a78bfa] text-white flex items-center justify-center shadow-lg shadow-violet-500/30 mb-3">
              <Sparkles className="h-7 w-7" />
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-violet-600 bg-violet-100/80 px-3 py-0.5 rounded-full mb-2">
              Protected Workspace
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Nexton P&amp;L
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Sign in with your User ID &amp; Password to access live Turso analytics
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                User ID
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Enter your User ID"
                  required
                  className="w-full rounded-xl border border-violet-200/80 bg-white/90 pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full rounded-xl border border-violet-200/80 bg-white/90 pl-10 pr-10 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-violet-700 transition cursor-pointer"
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
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#8b5cf6] py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-500/30 hover:opacity-95 transition cursor-pointer disabled:opacity-80"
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
                <div className="h-1.5 w-full rounded-full bg-violet-100 overflow-hidden">
                  <motion.div
                    initial={{ width: "20%" }}
                    animate={{ width: optimisticStage === "entering" ? "100%" : "68%" }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-violet-600 via-purple-500 to-emerald-400"
                  />
                </div>
                <p className="text-[11px] font-semibold text-center text-violet-700">
                  {optimisticStage === "entering"
                    ? "Accounts synced! Launching Dashboard..."
                    : "Connecting to Mumbai Turso cluster..."}
                </p>
              </div>
            )}
          </form>

          <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500 pt-1 border-t border-violet-100">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Session stays signed in until you click Logout</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
