"use client";

import { useState } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { Copy, Check, RefreshCw, ShieldCheck, Puzzle, AlertTriangle } from "lucide-react";

export default function AmazonExtensionPage() {
  const {
    accounts,
    selectedAccount,
    workspaceToken,
    refreshAccounts,
  } = useAmazonAccount();

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sellerInputs, setSellerInputs] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const portalUrl = typeof window !== "undefined" ? window.location.origin : "https://your-portal.vercel.app";

  const copy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const saveSellerId = async (accId: string, currentVal: string | null) => {
    const val = (sellerInputs[accId] ?? currentVal ?? "").trim().toUpperCase();
    setSavingId(accId);
    setMsg("");
    try {
      const res = await fetch("/api/amazon/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: accId, sellerId: val || null }),
      });
      if (res.ok) {
        await refreshAccounts();
        setMsg(`Updated Amazon Seller ID for store.`);
      }
    } finally {
      setSavingId(null);
    }
  };

  const rotateToken = async (accId: string) => {
    if (!window.confirm("Rotate this store's Extension Token? Existing extension connections using the old store token will need the new token.")) return;
    setSavingId(accId);
    try {
      const res = await fetch("/api/amazon/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: accId, rotateToken: true }),
      });
      if (res.ok) {
        await refreshAccounts();
        setMsg("Extension token rotated.");
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-1.5">
            <Puzzle className="h-3.5 w-3.5" /> Chrome Extension MV3 Bridge
          </div>
          <h1 className="text-2xl font-extrabold mt-1">Amazon Seller Central Extension Setup</h1>
          <p className="text-xs text-slate-300 mt-1">
            Sync Manage Inventory, Settlement V2, Orders, Returns &amp; Ads directly to Vercel + Turso, and show live Profit &amp; Break-Even badges inside Seller Central.
          </p>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      {/* Connection Credentials Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#232F3E]">1. Portal Connection Settings</h2>
            <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
              Multi-Store Auto-Match
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Portal URL</label>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={portalUrl}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800"
              />
              <button
                onClick={() => copy("url", portalUrl)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 text-white px-3 py-2 text-xs font-bold cursor-pointer"
              >
                {copiedKey === "url" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Amazon Workspace Sync Key (Recommended for Multi-Store)
            </label>
            <p className="text-[11px] text-slate-500 mb-1.5">
              Reads your Seller Central Merchant ID automatically and routes data only to the matching Amazon store below.
            </p>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={workspaceToken || "Loading..."}
                className="flex-1 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs font-mono text-slate-800"
              />
              <button
                onClick={() => workspaceToken && copy("ws", workspaceToken)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#FF9900] text-[#131921] px-3 py-2 text-xs font-extrabold cursor-pointer"
              >
                {copiedKey === "ws" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                Copy Key
              </button>
            </div>
          </div>

          {selectedAccount && (
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Single-Store Locked Token ({selectedAccount.name})
              </label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={selectedAccount.extToken}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700"
                />
                <button
                  onClick={() => copy("acc", selectedAccount.extToken)}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  {copiedKey === "acc" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Install Guide Card */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#232F3E]">2. Load Extension in Chrome</h2>
          <ol className="space-y-2 text-xs text-slate-700 list-decimal pl-4">
            <li>Open <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">chrome://extensions</code> in Google Chrome.</li>
            <li>Turn ON <b>Developer mode</b> (top-right toggle).</li>
            <li>Click <b>Load unpacked</b> and select <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">f:\NEXTONEPL\extension</code>.</li>
            <li>Click the Nexton Amazon Extension icon to open the <b>Side Panel</b>, paste your <b>Portal URL</b> + <b>Workspace Sync Key</b>, and click <b>Verify Connection</b>.</li>
            <li>Open <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">sellercentral.amazon.in</code> — the extension auto-detects your <b>Merchant / Seller ID</b> and locks onto the matching store.</li>
          </ol>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-[#C7511F] shrink-0 mt-0.5" />
            <span>
              <b>Account Safety Lock:</b> If Seller Central is logged into Seller ID <code className="font-mono">A2YYY...</code> while the portal store is bound to <code className="font-mono">A2XXX...</code>, the extension blocks uploading so two Amazon stores can never mix.
            </span>
          </div>
        </div>
      </div>

      {/* Amazon Accounts & Seller ID Binding Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-[#232F3E]">3. Amazon Store Accounts &amp; Seller ID Binding ({accounts.length})</h2>
            <p className="text-[11px] text-slate-500">Completely isolated from Flipkart accounts. Each Amazon store can bind its Amazon Merchant Token (Seller ID).</p>
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Click <b>Add Amazon Store</b> in the top bar first to create your Amazon India account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                  <th className="p-2.5">Store Name</th>
                  <th className="p-2.5">Amazon Seller ID (Merchant Token)</th>
                  <th className="p-2.5">Last Synced</th>
                  <th className="p-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acc) => {
                  const val = sellerInputs[acc.id] ?? acc.sellerId ?? "";
                  return (
                    <tr key={acc.id}>
                      <td className="p-2.5 font-bold text-[#232F3E]">
                        {acc.name}
                        <div className="text-[10px] font-mono text-slate-400">{acc.id}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            value={val}
                            onChange={(e) =>
                              setSellerInputs((prev) => ({ ...prev, [acc.id]: e.target.value.toUpperCase() }))
                            }
                            placeholder="e.g. A2XXXXXXXXXXXX (or bind from extension)"
                            className="w-60 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[#FF9900]"
                          />
                          <button
                            onClick={() => saveSellerId(acc.id, acc.sellerId)}
                            disabled={savingId === acc.id}
                            className="rounded-lg bg-[#232F3E] text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer hover:bg-[#37475A]"
                          >
                            Save ID
                          </button>
                        </div>
                      </td>
                      <td className="p-2.5 text-slate-500">
                        {acc.lastSyncedAt ? new Date(acc.lastSyncedAt).toLocaleString("en-IN") : "Never"}
                      </td>
                      <td className="p-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => copy(`tok-${acc.id}`, acc.extToken)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                          >
                            {copiedKey === `tok-${acc.id}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                            Token
                          </button>
                          <button
                            onClick={() => rotateToken(acc.id)}
                            disabled={savingId === acc.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-50 cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" /> Rotate
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
