import { NextResponse } from "next/server";
import { computeAccountPnl, fetchAccountRawData } from "@/lib/pnl-engine";

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const dateMode =
      searchParams.get("dateMode") === "settlement" ? "settlement" : "order";
    const selectedMonth = searchParams.get("month") || "all";
    const settledOnly = searchParams.get("settledOnly") === "true";
    const includeMatrix = searchParams.get("includeMatrix") !== "0";

    if (!accountId) {
      return NextResponse.json(
        { error: "accountId is required" },
        { status: 400 }
      );
    }

    // 1. Get full overview & available months
    let startDate: string | undefined;
    let endDate: string | undefined;
    if (selectedMonth !== "all" && /^\d{4}-\d{2}$/.test(selectedMonth)) {
      const [y, m] = selectedMonth.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      startDate = `${selectedMonth}-01`;
      endDate = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;
    }

    const preloaded = await fetchAccountRawData(accountId);

    const activeView = await computeAccountPnl({
      accountId,
      startDate,
      endDate,
      dateMode,
      adsMode: "sku",
      settledOnly,
      preloaded,
    });

    // 2. Build Month-by-Month Cohort Matrix across all availableMonths (in-memory, 0 extra DB calls; skipped when includeMatrix=0)
    const matrix = includeMatrix
      ? await Promise.all(
          activeView.availableMonths.map(async (ym) => {
            const [y, m] = ym.split("-").map(Number);
            const lastDay = new Date(y, m, 0).getDate();
            const mStart = `${ym}-01`;
            const mEnd = `${ym}-${String(lastDay).padStart(2, "0")}`;

            const res = await computeAccountPnl({
              accountId,
              startDate: mStart,
              endDate: mEnd,
              dateMode: "order",
              adsMode: "sku",
              settledOnly,
              preloaded,
            });

            let paidSameMonth = 0;
            let paidPlus1 = 0;
            let paidPlus2Plus = 0;

            const baseIndex = y * 12 + (m - 1);
            for (const pm of res.cohortMaturity.payoutByMonth) {
              const [py, pmo] = pm.month.split("-").map(Number);
              const diff = py * 12 + (pmo - 1) - baseIndex;
              if (diff <= 0) paidSameMonth += pm.count;
              else if (diff === 1) paidPlus1 += pm.count;
              else paidPlus2Plus += pm.count;
            }

            return {
              month: ym,
              totalOrders: res.cohortMaturity.totalActiveOrders,
              settledOrders: res.cohortMaturity.settledOrders,
              pendingOrders: res.cohortMaturity.pendingOrders,
              settledPct: res.cohortMaturity.settledPct,
              pendingExpectedGross: res.cohortMaturity.pendingExpectedGross,
              paidSameMonth,
              paidPlus1,
              paidPlus2Plus,
              grossSales: res.summary.grossSales,
              returnSales: res.summary.returnSales,
              netSales: res.summary.netSales,
              netSettlement: res.summary.netSettlement,
              actualBankCash: res.summary.actualBankCash,
              walletAdsCost: res.summary.walletAdsCost,
              walletAdsGst: res.summary.walletAdsGst,
              accountFines: res.summary.accountFines,
              accountAdjustmentsTotal: res.summary.accountAdjustmentsTotal,
              inputTaxCreditsTotal: res.summary.inputTaxCreditsTotal,
              actualEarnings: res.summary.actualEarnings,
              adsCost: res.summary.adsCost,
              cogs: res.summary.cogs,
              verifiedNetProfit: res.summary.verifiedNetProfit,
              missingCostSkus: Math.max(0, res.totalSkus - res.costedSkus),
            };
          })
        )
      : null;

    const activeTopSkus = [...activeView.skuRows]
      .sort((a, b) => (b.netSales ?? 0) - (a.netSales ?? 0))
      .slice(0, 8)
      .map((r) => ({
        sku: r.sku,
        productName: r.productName,
        totalDispatched: r.totalDispatched,
        deliveredQty: r.deliveredQty,
        rtoQty: r.rtoQty,
        returnQty: r.returnQty,
        netSales: r.netSales,
        netSettlement: r.netSettlement,
        adsCost: r.adsCost,
        cogs: r.cogs,
        netPnl: r.netPnl,
      }));

    return NextResponse.json({
      hasData: activeView.hasData,
      availableMonths: activeView.availableMonths,
      activeSummary: activeView.summary,
      activeMaturity: activeView.cohortMaturity,
      activeMissingCostSkus: Math.max(
        0,
        activeView.totalSkus - activeView.costedSkus
      ),
      activeTotalSkus: activeView.totalSkus,
      activeTopSkus,
      dataDiagnostics: activeView.dataDiagnostics,
      matrix,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to compute cohorts",
      },
      { status: 500 }
    );
  }
}
