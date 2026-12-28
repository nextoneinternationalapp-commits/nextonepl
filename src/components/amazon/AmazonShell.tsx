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
  Calculator,
  CalendarRange,
  Megaphone,
  Store,
  Calendar,
  Menu,
  X,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Trash2,
  Puzzle,
} from "lucide-react";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import {
  AmazonAccountProvider,
  useAmazonAccount,
  formatAmzMonthLabel,
} from "@/components/amazon/AmazonAccountContext";

const AMZ_NAV_ITEMS = [
  { href: "/amazon/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/amazon/cohorts", label: "Monthly Cohorts", icon: CalendarRange },
  { href: "/amazon/ads", label: "Ads & ROAS", icon: Megaphone },
  { href: "/amazon/extension", label: "Chrome Extension", icon: Puzzle },
  { href: "/amazon/uploads", label: "Uploads", icon: UploadCloud },
  { href: "/amazon/pnl", label: "P&L Analytics", icon: TrendingUp },
  { href: "/amazon/cost-sheet", label: "Cost Sheet", icon: TableProperties },
  { href: "/amazon/simulator", label: "Price Simulator", icon: Calculator },
  { href: "/amazon/action-required", label: "Action Required", icon: AlertCircle },
  { href: "/amazon/unmapped", label: "Unmapped & Audit", icon: AlertCircle },
];

function AmazonShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    accounts,
    selectedAccountId,
    setSelectedAccountId,
    selectedAccount,
    refreshAccounts,
    selectedMonth,
    setSelectedMonth,
    availableMonths,
  } = useAmazonAccount();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSellerId, setNewSellerId] = useState("");
  const [newGstin, setNewGstin] = useState("");
  const [creating, setCreating] = useState(false);
  const [switchingToFk, setSwitchingToFk] = useState(false);

  useEffect(() => {
    setSwitchingToFk(false);
  }, [pathname]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/amazon/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          sellerId: newSellerId.trim() || null,
          gstin: newGstin.trim() || null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setNewName("");
        setNewSellerId("");
        setNewGstin("");
        setShowAddAccount(false);
        await refreshAccounts();
        if (data.account?.id) setSelectedAccountId(data.account.id);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!selectedAccountId) return;
    const accName = selectedAccount?.name || "this Amazon store";
    if (
      !window.confirm(
        `Permanently delete Amazon store "${accName}" and ALL its Amazon orders, settlements, returns, ads, and cost sheets? Flipkart accounts are never affected.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/amazon/accounts?id=${encodeURIComponent(selectedAccountId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshAccounts();
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden flex bg-[#f3f5f7] text-slate-900">
      {/* Desktop Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 82 : 242 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        className="hidden lg:flex flex-col shrink-0 h-screen p-3 z-30"
      >
        <div className="rounded-3xl h-full flex flex-col p-3 overflow-hidden bg-[#131921] text-white border border-[#232F3E] shadow-xl">
          <div
            className={cn(
              "flex mb-6 px-1",
              collapsed ? "flex-col items-center gap-2.5" : "flex-row items-center justify-between gap-2"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 shrink-0 rounded-2xl overflow-hidden shadow-lg shadow-amber-500/20">
                <img src="/icon.svg" alt="Nexton Logo" className="h-full w-full object-cover" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="font-extrabold text-sm tracking-tight text-white">Nexton P&amp;L</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#FF9900]">
                    Amazon Central
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="p-2 rounded-xl transition cursor-pointer shrink-0 bg-[#232F3E] text-[#FF9900] hover:bg-[#37475A]"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-1.5 relative z-0 overflow-y-auto pr-0.5">
            {AMZ_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/amazon/dashboard"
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
                      ? "text-[#131921]"
                      : "text-slate-300 hover:text-[#FF9900] hover:bg-[#232F3E]"
                  )}
                >
                  {isActive && (
                    <motion.div
                      layoutId="amz-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 z-0 rounded-2xl shadow-lg bg-gradient-to-r from-[#FF9900] to-[#FFB84D] shadow-amber-500/30"
                    />
                  )}
                  <Icon
                    className={cn(
                      "relative z-10 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110",
                      isActive ? "text-[#131921]" : "text-[#FF9900]"
                    )}
                  />
                  {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>

          {!collapsed && (
            <div className="mt-3 rounded-2xl bg-[#232F3E] border border-white/10 p-3 space-y-1.5 text-[11px] shrink-0">
              <div className="font-bold text-white flex items-center justify-between">
                <span>Isolated Amazon DB</span>
                <span className="h-2 w-2 rounded-full bg-[#FF9900] animate-pulse" />
              </div>
              <div className="text-slate-300 text-[10px]">
                Separate `amz_accounts` &amp; `amz_*` tables. Zero impact on Flipkart.
              </div>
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
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              className="w-64 h-full bg-[#131921] text-white p-4 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <span className="font-bold text-[#FF9900]">Nexton Amazon</span>
                <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {AMZ_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/amazon/dashboard"
                      ? pathname === item.href
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-medium",
                        isActive ? "bg-[#FF9900] text-[#131921] font-bold" : "text-slate-300"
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

      {/* Right Pane */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="shrink-0 z-20 px-4 lg:px-6 pt-3 pb-2">
          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200"
              >
                <Menu className="h-4 w-4 text-slate-700" />
              </button>

              {/* Platform Switch */}
              <div className="inline-flex items-center rounded-2xl bg-slate-900/5 p-1 border border-slate-200/80 shadow-inner text-xs font-extrabold gap-1">
                <button
                  onClick={() => {
                    setSwitchingToFk(true);
                    router.push("/");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer text-slate-600 hover:text-slate-900 hover:bg-white/60"
                >
                  <span className="h-2 w-2 rounded-full bg-violet-400" />
                  Flipkart
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all bg-[#232F3E] text-[#FF9900] shadow-md shadow-slate-900/25 ring-1 ring-[#FF9900]/40"
                >
                  <span className="h-2 w-2 rounded-full bg-[#FF9900]" />
                  Amazon
                </button>
              </div>

              {/* Amazon-only Account Dropdown */}
              <div className="flex items-center gap-2 rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-1.5 text-xs font-medium text-slate-800">
                <Store className="h-3.5 w-3.5 text-[#C7511F]" />
                {accounts.length === 0 ? (
                  <span className="text-amber-800 font-semibold">No Amazon Store</span>
                ) : (
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="bg-transparent outline-none cursor-pointer font-bold text-[#232F3E]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} {acc.sellerId ? `(${acc.sellerId})` : "(Unbound)"}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <button
                onClick={() => setShowAddAccount(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#FF9900]/20 hover:bg-[#FF9900]/30 border border-[#FF9900]/40 px-3 py-1.5 text-xs font-bold text-[#232F3E] transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Amazon Store
              </button>

              {selectedAccountId && (
                <button
                  onClick={handleDeleteAccount}
                  title="Delete selected Amazon store"
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}

              {/* Amazon Month Filter */}
              <div className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium border border-slate-200 bg-slate-50 text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-[#C7511F] shrink-0" />
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent outline-none cursor-pointer font-bold text-slate-800 pr-1"
                >
                  <option value="all">All Loaded Periods</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatAmzMonthLabel(ym)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/amazon/extension"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#232F3E] text-[#FF9900] px-3 py-1.5 text-[11px] font-bold hover:bg-[#37475A] transition"
              >
                <Puzzle className="h-3.5 w-3.5" />
                <span>Extension Setup</span>
              </Link>
              <div className="hidden md:flex items-center gap-1.5 rounded-xl bg-emerald-100/70 border border-emerald-200/80 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Turso Connected</span>
              </div>
              <button
                onClick={handleLogout}
                title="Logout from Nexton P&L"
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 lg:px-6 py-3">
          {accounts.length === 0 && !pathname.startsWith("/amazon/extension") ? (
            <div className="rounded-2xl bg-white border border-amber-200 p-8 text-center max-w-xl mx-auto mt-10 space-y-3 shadow-sm">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-[#232F3E] text-[#FF9900] flex items-center justify-center">
                <Store className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-extrabold text-[#232F3E]">Create Your First Amazon Store Account</h2>
              <p className="text-xs text-slate-500">
                Amazon accounts are completely separate from Flipkart. Add your Amazon India store and optionally link its Seller ID (Merchant Token) so the Chrome Extension always syncs to the right store.
              </p>
              <button
                onClick={() => setShowAddAccount(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Create Amazon Store
              </button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Add Amazon Store Modal */}
      <AnimatePresence>
        {showAddAccount && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowAddAccount(false)}
          >
            <motion.form
              initial={{ scale: 0.94, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateAccount}
              className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl border border-slate-200"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#232F3E]">Add Amazon India Store</h3>
                <button
                  type="button"
                  onClick={() => setShowAddAccount(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Store Name *</label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Nexton Oils Amazon IN"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#FF9900]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Amazon Seller ID / Merchant Token (Optional — auto-detected by extension)
                </label>
                <input
                  value={newSellerId}
                  onChange={(e) => setNewSellerId(e.target.value.toUpperCase())}
                  placeholder="e.g. A2XXXXXXXXXXXX"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono outline-none focus:border-[#FF9900]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN (Optional)</label>
                <input
                  value={newGstin}
                  onChange={(e) => setNewGstin(e.target.value.toUpperCase())}
                  placeholder="24XXXXXXXXXX1Z5"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono outline-none focus:border-[#FF9900]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAccount(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-[#FF9900] hover:bg-[#e88b00] px-4 py-2 text-xs font-extrabold text-[#131921] cursor-pointer"
                >
                  {creating ? "Creating..." : "Create Amazon Store"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Switching back to Flipkart loader */}
      <AnimatePresence>
        {switchingToFk && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-sm"
          >
            <div className="rounded-2xl px-7 py-5 shadow-2xl border bg-white text-slate-900 border-violet-200 flex items-center gap-4">
              <div className="h-8 w-8 rounded-full border-3 border-violet-600 border-t-transparent animate-spin" />
              <div>
                <div className="text-sm font-extrabold">Switching to Flipkart Workspace...</div>
                <div className="text-xs text-slate-500 mt-0.5">Loading isolated Flipkart workspace</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AmazonShell({ children }: { children: React.ReactNode }) {
  return (
    <AmazonAccountProvider>
      <AmazonShellInner>{children}</AmazonShellInner>
    </AmazonAccountProvider>
  );
}
