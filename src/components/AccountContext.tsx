"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import { usePathname } from "next/navigation";

export interface AccountItem {
  id: string;
  name: string;
  marketplace: string;
  gstin: string | null;
  isActive: boolean;
}

export type DateMode = "order" | "settlement";
export const ENABLE_SETTLED_ONLY_UI = false;

interface AccountContextValue {
  accounts: AccountItem[];
  selectedAccountId: string;
  setSelectedAccountId: (id: string) => void;
  selectedAccount: AccountItem | undefined;
  refreshAccounts: () => Promise<void>;
  loadingAccounts: boolean;
  selectedMonth: string; // "all" or "YYYY-MM"
  setSelectedMonth: (m: string) => void;
  dateMode: DateMode;
  setDateMode: (mode: DateMode) => void;
  settledOnly: boolean;
  setSettledOnly: (v: boolean) => void;
  availableMonths: string[];
  setAvailableMonths: (months: string[]) => void;
  dateQueryParams: string;
  selectedMonthLabel: string;
  switchingAccountName: string | null;
}

const AccountContext = createContext<AccountContextValue>({
  accounts: [],
  selectedAccountId: "",
  setSelectedAccountId: () => {},
  selectedAccount: undefined,
  refreshAccounts: async () => {},
  loadingAccounts: true,
  selectedMonth: "all",
  setSelectedMonth: () => {},
  dateMode: "order",
  setDateMode: () => {},
  settledOnly: false,
  setSettledOnly: () => {},
  availableMonths: [],
  setAvailableMonths: () => {},
  dateQueryParams: "&dateMode=order",
  selectedMonthLabel: "All Loaded Periods",
  switchingAccountName: null,
});

export function formatMonthLabel(ym: string): string {
  if (ym === "all") return "All Loaded Periods";
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [dateMode, setDateMode] = useState<DateMode>("order");
  const [settledOnly, setSettledOnly] = useState(false);
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [switchingAccountName, setSwitchingAccountName] = useState<string | null>(null);

  // Instant 0ms hydration from cached accounts before network finishes
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const cached = localStorage.getItem("nexton_accounts_cache");
      const savedId = localStorage.getItem("nexton_selected_account");
      if (cached) {
        const parsed = JSON.parse(cached) as AccountItem[];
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
    if (typeof window !== "undefined" && window.location.pathname === "/login") {
      setLoadingAccounts(false);
      return;
    }
    try {
      const res = await fetch("/api/accounts", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: AccountItem[] = data.accounts ?? [];
      setAccounts(list);
      if (typeof window !== "undefined") {
        localStorage.setItem("nexton_accounts_cache", JSON.stringify(list));
      }
      const savedId =
        typeof window !== "undefined"
          ? localStorage.getItem("nexton_selected_account")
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
    if (pathname !== "/login") {
      refreshAccounts();
    }
  }, [pathname, refreshAccounts]);

  const handleSelectAccount = useCallback(
    (id: string) => {
      if (id !== selectedAccountId) {
        const target = accounts.find((a) => a.id === id);
        if (target) {
          setSwitchingAccountName(target.name);
          setTimeout(() => {
            setSwitchingAccountName((curr) =>
              curr === target.name ? null : curr
            );
          }, 850);
        }
      }
      setSelectedAccountId(id);
      setSelectedMonth("all");
      setAvailableMonths([]);
      if (typeof window !== "undefined") {
        localStorage.setItem("nexton_selected_account", id);
      }
    },
    [accounts, selectedAccountId]
  );

  const dateQueryParams = useMemo(() => {
    const settledParam = `&settledOnly=${settledOnly}`;
    if (selectedMonth === "all" || !/^\d{4}-\d{2}$/.test(selectedMonth)) {
      return `&dateMode=${dateMode}${settledParam}`;
    }
    const [y, m] = selectedMonth.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const startDate = `${selectedMonth}-01`;
    const endDate = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;
    return `&dateMode=${dateMode}${settledParam}&startDate=${startDate}&endDate=${endDate}`;
  }, [selectedMonth, dateMode, settledOnly]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const selectedMonthLabel = formatMonthLabel(selectedMonth);

  return (
    <AccountContext.Provider
      value={{
        accounts,
        selectedAccountId,
        setSelectedAccountId: handleSelectAccount,
        selectedAccount,
        refreshAccounts,
        loadingAccounts,
        selectedMonth,
        setSelectedMonth,
        dateMode,
        setDateMode,
        settledOnly,
        setSettledOnly,
        availableMonths,
        setAvailableMonths,
        dateQueryParams,
        selectedMonthLabel,
        switchingAccountName,
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  return useContext(AccountContext);
}
