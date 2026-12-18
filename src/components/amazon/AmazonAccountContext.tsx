"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

export interface AmzAccountItem {
  id: string;
  name: string;
  sellerId: string | null;
  marketplaceId: string;
  gstin: string | null;
  extToken: string;
  lastSyncedAt: string | number | null;
  isActive: boolean;
}

interface AmazonAccountContextValue {
  accounts: AmzAccountItem[];
  selectedAccountId: string;
  setSelectedAccountId: (id: string) => void;
  selectedAccount: AmzAccountItem | undefined;
  workspaceToken: string;
  refreshAccounts: () => Promise<void>;
  loadingAccounts: boolean;
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  availableMonths: string[];
  setAvailableMonths: (months: string[]) => void;
}

const AmazonAccountContext = createContext<AmazonAccountContextValue>({
  accounts: [],
  selectedAccountId: "",
  setSelectedAccountId: () => {},
  selectedAccount: undefined,
  workspaceToken: "",
  refreshAccounts: async () => {},
  loadingAccounts: true,
  selectedMonth: "all",
  setSelectedMonth: () => {},
  availableMonths: [],
  setAvailableMonths: () => {},
});

export function formatAmzMonthLabel(ym: string): string {
  if (ym === "all") return "All Loaded Periods";
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export function AmazonAccountProvider({ children }: { children: React.ReactNode }) {
  const [accounts, setAccounts] = useState<AmzAccountItem[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [workspaceToken, setWorkspaceToken] = useState("");
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const cached = localStorage.getItem("nexton_amz_accounts_cache");
      const savedId = localStorage.getItem("nexton_amz_selected_account");
      if (cached) {
        const parsed = JSON.parse(cached) as AmzAccountItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setAccounts(parsed);
          setSelectedAccountId((prev) => {
            if (prev && parsed.some((a) => a.id === prev)) return prev;
            if (savedId && parsed.some((a) => a.id === savedId)) return savedId;
            return parsed[0]?.id ?? "";
          });
          setLoadingAccounts(false);
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }, []);

  const refreshAccounts = useCallback(async () => {
    try {
      const res = await fetch("/api/amazon/accounts", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: AmzAccountItem[] = data.accounts ?? [];
      setAccounts(list);
      if (data.workspaceToken) setWorkspaceToken(data.workspaceToken);
      if (typeof window !== "undefined") {
        localStorage.setItem("nexton_amz_accounts_cache", JSON.stringify(list));
      }
      const savedId =
        typeof window !== "undefined"
          ? localStorage.getItem("nexton_amz_selected_account")
          : null;
      setSelectedAccountId((prev) => {
        if (prev && list.some((a) => a.id === prev)) return prev;
        if (savedId && list.some((a) => a.id === savedId)) return savedId;
        return list[0]?.id ?? "";
      });
    } finally {
      setLoadingAccounts(false);
    }
  }, []);

  useEffect(() => {
    refreshAccounts();
  }, [refreshAccounts]);

  const handleSelectAccount = useCallback((id: string) => {
    setSelectedAccountId(id);
    setSelectedMonth("all");
    setAvailableMonths([]);
    if (typeof window !== "undefined") {
      localStorage.setItem("nexton_amz_selected_account", id);
    }
  }, []);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);

  return (
    <AmazonAccountContext.Provider
      value={{
        accounts,
        selectedAccountId,
        setSelectedAccountId: handleSelectAccount,
        selectedAccount,
        workspaceToken,
        refreshAccounts,
        loadingAccounts,
        selectedMonth,
        setSelectedMonth,
        availableMonths,
        setAvailableMonths,
      }}
    >
      {children}
    </AmazonAccountContext.Provider>
  );
}

export function useAmazonAccount() {
  return useContext(AmazonAccountContext);
}
