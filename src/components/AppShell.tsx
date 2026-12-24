"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  UploadCloud,
  TrendingUp,
  TableProperties,
  AlertCircle,
  Sparkles,
  Store,
  Calendar,
  Menu,
  X,
  Calculator,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarRange,
  LogOut,
  Trash2,
  FileSpreadsheet,
  Wallet,
  Puzzle,
  Sparkles as SparklesIcon,
} from "lucide-react";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import {
  AccountProvider,
  useAccount,
  formatMonthLabel,
  ENABLE_SETTLED_ONLY_UI,
} from "@/components/AccountContext";
import { AmazonShell } from "@/components/amazon/AmazonShell";
import { AmbientMesh3D } from "@/components/AmbientMesh3D";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/cohorts", label: "Monthly Cohorts", icon: CalendarRange },
  { href: "/net-earnings", label: "Net Earnings & Ads", icon: Wallet },
  { href: "/extension-dashboard", label: "Extension Hub", icon: SparklesIcon },
  { href: "/seller-hub-sync", label: "Seller Hub Sync", icon: Puzzle },
  { href: "/official-pnl", label: "Official P&L Reports", icon: FileSpreadsheet },
  { href: "/uploads", label: "Uploads", icon: UploadCloud },
  { href: "/pnl", label: "P&L Analytics", icon: TrendingUp },
  { href: "/cost-sheet", label: "Cost Sheet", icon: TableProperties },
  { href: "/action-required", label: "Action Required", icon: AlertCircle },
  { href: "/simulator", label: "Price Simulator", icon: Calculator },
];

const AMZ_NAV_ITEMS = [
  { href: "/amazon/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/amazon/uploads", label: "Uploads", icon: UploadCloud },
  { href: "/amazon/pnl", label: "P&L Analytics", icon: TrendingUp },
  { href: "/amazon/cost-sheet", label: "Cost Sheet", icon: TableProperties },
  { href: "/amazon/stuck", label: "Stuck & Warehouse", icon: AlertCircle },
  { href: "/amazon/unmapped", label: "Unmapped & Audit", icon: Calculator },
];

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAmazon = pathname.startsWith("/amazon");
  const activeNav = isAmazon ? AMZ_NAV_ITEMS : NAV_ITEMS;
  const [switchingPlatform, setSwitchingPlatform] = useState<"flipkart" | "amazon" | null>(null);

  useEffect(() => {
    setSwitchingPlatform(null);
  }, [pathname]);
  const {
    accounts,
    selectedAccountId,
    setSelectedAccountId,
    refreshAccounts,
    selectedMonth,
    setSelectedMonth,
    settledOnly,
    setSettledOnly,
    availableMonths,
    switchingAccountName,
  } = useAccount();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMarketplace, setNewMarketplace] = useState("flipkart");
  const [creating, setCreating] = useState(false);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setShowAddAccount(false);
    const trimmed = newName.trim();
    setNewName("");
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, marketplace: newMarketplace }),
      });
      if (res.ok) {
        const data = await res.json();
        await refreshAccounts();
        if (data.account?.id) setSelectedAccountId(data.account.id);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className={cn("relative h-screen w-screen overflow-hidden flex text-slate-900 transition-colors", isAmazon ? "bg-[#f3f5f7]" : "bg-[#f6f4ff]")}>
      {/* Animated Ambient Lavender Mesh Orbs + 3D Crystal Dust */}
      <AmbientMesh3D />
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="orb-1 absolute -top-32 -left-24 h-[460px] w-[460px] rounded-full bg-gradient-to-br from-violet-300/45 via-purple-200/35 to-transparent blur-3xl" />
        <div className="orb-2 absolute top-1/3 -right-24 h-[420px] w-[420px] rounded-full bg-gradient-to-bl from-indigo-200/40 via-violet-200/30 to-transparent blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-[340px] w-[520px] rounded-full bg-gradient-to-t from-purple-200/30 to-transparent blur-3xl" />
      </div>

      {/* Fixed Viewport-Locked Glass Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 82 : 242 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        className="hidden lg:flex flex-col shrink-0 h-screen p-3 z-30"
      >
        <div className={cn("rounded-3xl h-full flex flex-col p-3 overflow-hidden transition-colors", isAmazon ? "bg-[#131921] text-white border border-[#232F3E] shadow-xl" : "glass-panel")}>
          {/* Brand + Collapse Toggle (stacks cleanly when collapsed!) */}
          <div
            className={cn(
              "flex mb-6 px-1",
              collapsed
                ? "flex-col items-center gap-2.5"
                : "flex-row items-center justify-between gap-2"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 shrink-0 rounded-2xl overflow-hidden shadow-lg shadow-violet-500/30">
                <img src="/icon.svg" alt="Nexton Logo" className="h-full w-full object-cover" />
              </div>
              {!collapsed && (
                <motion.div
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="truncate"
                >
                  <div className={cn("font-extrabold text-sm tracking-tight", isAmazon ? "text-white" : "text-slate-900")}>
                    Nexton P&amp;L
                  </div>
                  <div className={cn("text-[10px] font-bold uppercase tracking-wider", isAmazon ? "text-[#FF9900]" : "text-violet-600")}>
                    {isAmazon ? "Amazon Central" : "Workspace"}
                  </div>
                </motion.div>
              )}
            </div>
            <button
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "p-2 rounded-xl transition cursor-pointer shrink-0",
                isAmazon ? "bg-[#232F3E] text-[#FF9900] hover:bg-[#37475A]" : "bg-violet-50/80 text-violet-700 hover:bg-violet-100"
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 space-y-1.5 relative z-0 overflow-y-auto pr-0.5">
            {activeNav.map((item) => {
              const isActive =
                item.href === "/" || item.href === "/amazon/dashboard"
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "relative isolate group flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors",
                    collapsed && "justify-center px-0",
                    isActive
                      ? isAmazon
                        ? "text-[#131921]"
                        : "text-white"
                      : isAmazon
                      ? "text-slate-300 hover:text-[#FF9900] hover:bg-[#232F3E]"
                      : "text-slate-600 hover:text-violet-800 hover:bg-violet-50/70"
                  )}
                >
                  {isActive && (
                    <motion.div
                      layoutId="glass-nav-pill"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className={cn(
                        "absolute inset-0 z-0 rounded-2xl shadow-lg",
                        isAmazon
                          ? "bg-gradient-to-r from-[#FF9900] to-[#FFB84D] shadow-amber-500/30"
                          : "bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#8b5cf6] shadow-violet-600/30"
                      )}
                    />
                  )}
                  <Icon
                    className={cn(
                      "relative z-10 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110",
                      isActive ? (isAmazon ? "text-[#131921]" : "text-white") : (isAmazon ? "text-[#FF9900]" : "text-violet-600")
                    )}
                  />
                  {!collapsed && (
                    <span className="relative z-10 truncate">{item.label}</span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Compact Channel Pill */}
          {!collapsed ? (
            <div className="mt-3 rounded-2xl glass-subtle p-3 space-y-1.5 text-[11px] shrink-0">
              <div className="font-bold text-slate-700 flex items-center justify-between">
                <span>Channels</span>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span>Flipkart</span>
                <span className="font-semibold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full text-[10px]">
                  Live
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Meesho • Amazon</span>
                <span className="text-[10px]">Next</span>
              </div>
            </div>
          ) : (
            <div
              className="mt-3 flex justify-center shrink-0"
              title="Flipkart Live"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
          )}
        </div>
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 350, damping: 32 }}
              className="w-64 h-full glass-panel p-4 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <span className="font-bold text-slate-900">Nexton P&amp;L</span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-violet-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {activeNav.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-medium",
                        isActive
                          ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white"
                          : "text-slate-600"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right Pane: Locked Topbar + Smooth Independent Scrollable Content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="shrink-0 z-20 px-4 lg:px-6 pt-3 pb-2">
          <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl glass-subtle hover:bg-violet-50"
              >
                <Menu className="h-4 w-4 text-slate-700" />
              </button>

              <div className="inline-flex items-center rounded-2xl bg-slate-900/5 p-1 border border-slate-200/80 shadow-inner text-xs font-extrabold gap-1">
                <button
                  onClick={() => {
                    if (!isAmazon) return;
                    setSwitchingPlatform("flipkart");
                    router.push("/");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer",
                    !isAmazon
                      ? "bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6] text-white shadow-md shadow-violet-500/25"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", !isAmazon ? "bg-amber-300" : "bg-violet-400")} />
                  Flipkart
                </button>
                <button
                  onClick={() => {
                    if (isAmazon) return;
                    setSwitchingPlatform("amazon");
                    router.push("/amazon/dashboard");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer",
                    isAmazon
                      ? "bg-[#232F3E] text-[#FF9900] shadow-md shadow-slate-900/25 ring-1 ring-[#FF9900]/40"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", isAmazon ? "bg-[#FF9900]" : "bg-amber-400")} />
                  Amazon
                </button>
              </div>

              <div className="flex items-center gap-2 rounded-xl glass-subtle px-3 py-1.5 text-xs font-medium text-slate-700">
                <Store className="h-3.5 w-3.5 text-violet-600" />
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="bg-transparent outline-none cursor-pointer font-semibold text-slate-800"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => setShowAddAccount(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-violet-100/80 hover:bg-violet-200/80 px-3 py-1.5 text-xs font-semibold text-violet-800 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Account
              </button>

              {selectedAccountId && (
                <button
                  onClick={async () => {
                    const accName = accounts.find((a) => a.id === selectedAccountId)?.name || "this account";
                    if (!window.confirm(`Permanently delete account "${accName}" and ALL its orders, settlements, ads, cost sheets, and upload history from Turso DB? This cannot be undone.`)) return;
                    try {
                      const res = await fetch(`/api/accounts?id=${encodeURIComponent(selectedAccountId)}`, { method: "DELETE" });
                      if (res.ok) {
                        await refreshAccounts();
                      }
                    } catch {}
                  }}
                  title="Delete selected account and all its DB data"
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-50/90 hover:bg-rose-100 border border-rose-200/70 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}

              <div
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium border transition",
                  selectedMonth !== "all"
                    ? "bg-violet-100/80 border-violet-300 text-violet-900 shadow-xs"
                    : "glass-subtle text-slate-700 border-violet-200/70"
                )}
              >
                <Calendar className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent outline-none cursor-pointer font-bold text-slate-800 pr-1"
                >
                  <option value="all">All Loaded Periods</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {ym === selectedMonth ? `✓ ${formatMonthLabel(ym)}` : formatMonthLabel(ym)}
                    </option>
                  ))}
                  {selectedMonth !== "all" && !availableMonths.includes(selectedMonth) && (
                    <option value={selectedMonth}>
                      ✓ {formatMonthLabel(selectedMonth)} (Manual)
                    </option>
                  )}
                </select>
              </div>

              {/* Full Data Mode vs Settled-Only Mode Toggle */}
              {ENABLE_SETTLED_ONLY_UI && (
                <div className="inline-flex items-center rounded-xl glass-subtle p-0.5 border border-violet-200/70 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSettledOnly(false)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition cursor-pointer",
                      !settledOnly
                        ? "bg-violet-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    Full Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettledOnly(true)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition cursor-pointer",
                      settledOnly
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    Settled Only
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-emerald-100/70 border border-emerald-200/80 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Turso Connected</span>
              </div>
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 text-white text-xs font-bold flex items-center justify-center shadow-sm">
                N
              </div>
              <button
                onClick={handleLogout}
                title="Logout from Nexton P&L"
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50/90 hover:bg-rose-100 border border-rose-200/80 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <main className="flex-1 overflow-y-auto px-4 lg:px-6 py-3">
          {children}
        </main>
      </div>

      {/* Platform Switch Optimistic Overlay */}
      <AnimatePresence>
        {switchingPlatform && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className={cn(
                "rounded-2xl px-7 py-5 shadow-2xl border flex items-center gap-4",
                switchingPlatform === "amazon"
                  ? "bg-[#232F3E] text-white border-[#FF9900]"
                  : "bg-white text-slate-900 border-violet-200"
              )}
            >
              <div
                className={cn(
                  "h-8 w-8 rounded-full border-3 border-t-transparent animate-spin",
                  switchingPlatform === "amazon" ? "border-[#FF9900]" : "border-violet-600"
                )}
              />
              <div>
                <div className="text-sm font-extrabold">
                  {switchingPlatform === "amazon" ? "Switching to Amazon Seller Central..." : "Switching to Flipkart Workspace..."}
                </div>
                <div className={cn("text-xs mt-0.5", switchingPlatform === "amazon" ? "text-slate-300" : "text-slate-500")}>
                  Loading isolated database &amp; analytics
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Account Modal */}
      <AnimatePresence>
        {showAddAccount && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowAddAccount(false)}
          >
            <motion.form
              initial={{ scale: 0.94, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 8 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateAccount}
              className="w-full max-w-md glass-panel rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Add Seller Account
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddAccount(false)}
                  className="p-1.5 rounded-xl hover:bg-violet-100/60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Account Name
                </label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Levelup NOV"
                  required
                  className="w-full rounded-xl glass-subtle px-3 py-2 text-sm outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Marketplace
                </label>
                <select
                  value={newMarketplace}
                  onChange={(e) => setNewMarketplace(e.target.value)}
                  className="w-full rounded-xl glass-subtle px-3 py-2 text-sm outline-none focus:border-violet-400"
                >
                  <option value="flipkart">Flipkart</option>
                  <option value="meesho">Meesho (Upcoming)</option>
                  <option value="amazon">Amazon (Upcoming)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAccount(false)}
                  className="rounded-xl glass-subtle px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-500/25 disabled:opacity-60 cursor-pointer"
                >
                  {creating ? "Saving..." : "Create Account"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Optimistic Central Account Switch Loader Popup */}
      <AnimatePresence>
        {switchingAccountName && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -8 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="glass-panel bg-white/95 rounded-3xl px-8 py-7 max-w-sm w-full text-center shadow-2xl border border-violet-200/80 space-y-4"
            >
              <div className="relative mx-auto h-14 w-14 flex items-center justify-center">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
                  className="absolute inset-0 rounded-2xl border-2 border-violet-200 border-t-violet-600"
                />
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 text-white flex items-center justify-center shadow-md shadow-violet-500/25">
                  <Store className="h-5 w-5" />
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-violet-600">
                  Switching Workspace
                </p>
                <h3 className="text-lg font-extrabold text-slate-900 truncate">
                  Logging in to {switchingAccountName}
                </h3>
                <p className="text-xs text-slate-500">
                  Syncing Turso P&amp;L, Monthly Cohorts &amp; Cost Sheet...
                </p>
              </div>
              <div className="h-1.5 w-full rounded-full bg-violet-100 overflow-hidden">
                <motion.div
                  initial={{ x: "-100%" }}
                  animate={{ x: "100%" }}
                  transition={{ repeat: Infinity, duration: 0.9, ease: "easeInOut" }}
                  className="h-full w-1/2 rounded-full bg-gradient-to-r from-violet-500 via-purple-500 to-emerald-400"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/amazon")) {
    return <AmazonShell>{children}</AmazonShell>;
  }
  return (
    <AccountProvider>
      <ShellInner>{children}</ShellInner>
    </AccountProvider>
  );
}
