import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkEarningsSkuSnapshots, fkEarningsSubmissions, fkReportSubmissions, skuCosts } from "@/db/schema";
import { ensureFkExtensionSchema } from "@/lib/flipkart/ensure-ext-schema";
import { computeAccountPnl } from "@/lib/pnl-engine";

export const maxDuration = 60;

function monthBounds(ym: string): { startDate: string; endDate: string } {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    startDate: `${ym}-01`,
    endDate: `${ym}-${String(lastDay).padStart(2, "0")}`,
  };
}

function norm(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^SKU:\s*/i, "")
    .trim()
    .toLowerCase();
}

export async function GET(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const recompute = searchParams.get("recompute") === "true";

    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const db = getDb();

    const [approvedSubs, skuSnaps, costRows, reports] = await Promise.all([
      db
        .select()
        .from(fkEarningsSubmissions)
        .where(
          and(
            eq(fkEarningsSubmissions.accountId, accountId),
            eq(fkEarningsSubmissions.status, "approved")
          )
        )
        .orderBy(desc(fkEarningsSubmissions.periodMonth)),
      db
        .select()
        .from(fkEarningsSkuSnapshots)
        .where(eq(fkEarningsSkuSnapshots.accountId, accountId)),
      db
        .select({
          sku: skuCosts.sku,
          productName: skuCosts.productName,
          productCost: skuCosts.productCost,
          packagingCost: skuCosts.packagingCost,
          freightIn: skuCosts.freightIn,
          labourCost: skuCosts.labourCost,
          otherCost: skuCosts.otherCost,
          isCostWithGst: skuCosts.isCostWithGst,
          purchaseGstPct: skuCosts.purchaseGstPct,
        })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId)),
      db
        .select({
          id: fkReportSubmissions.id,
          fileName: fkReportSubmissions.fileName,
          uploadType: fkReportSubmissions.uploadType,
          fileSizeBytes: fkReportSubmissions.fileSizeBytes,
          rowCount: fkReportSubmissions.rowCount,
          dateFrom: fkReportSubmissions.dateFrom,
          dateTo: fkReportSubmissions.dateTo,
          skuMatchPct: fkReportSubmissions.skuMatchPct,
          identityStatus: fkReportSubmissions.identityStatus,
          status: fkReportSubmissions.status,
          submittedByLabel: fkReportSubmissions.submittedByLabel,
          reviewNote: fkReportSubmissions.reviewNote,
          submittedAt: fkReportSubmissions.submittedAt,
          reviewedAt: fkReportSubmissions.reviewedAt,
        })
        .from(fkReportSubmissions)
        .where(eq(fkReportSubmissions.accountId, accountId))
        .orderBy(desc(fkReportSubmissions.submittedAt)),
    ]);

    // Build Reconciliation Diff rows (Seller Hub Approved vs Nexton Uploaded Reports)
    const reconciliation = [];
    for (const sub of approvedSubs) {
      let portalNetSales = 0;
      let portalBankCash = 0;
      let portalActualEarnings = 0;
      let hasPortalData = false;

      if (recompute || !sub.diffJson) {
        try {
          const { startDate, endDate } = monthBounds(sub.periodMonth);
          const pnl = await computeAccountPnl({
            accountId,
            startDate,
            endDate,
            dateMode: "order",
          });
          portalNetSales = Number(pnl.summary.netSales || 0);
          portalBankCash = Number(pnl.summary.actualBankCash ?? pnl.summary.netSettlement ?? 0);
          portalActualEarnings = Number(pnl.summary.actualEarnings ?? portalBankCash);
          hasPortalData = pnl.summary.totalDispatched > 0 || portalNetSales !== 0 || portalBankCash !== 0;

          // Persist refreshed diff snapshot for fast subsequent reads
          const diffObj = {
            nextonNetSales: portalNetSales,
            nextonBankCash: portalBankCash,
            nextonActualEarnings: portalActualEarnings,
            deltaNetSales: Number((sub.netSales - portalNetSales).toFixed(2)),
            deltaBankSettlement: Number((sub.bankSettlement - portalBankCash).toFixed(2)),
            deltaEarnings: Number((sub.netEarnings - portalActualEarnings).toFixed(2)),
            flagged: Math.abs(sub.bankSettlement - portalBankCash) > 100 || Math.abs(sub.netSales - portalNetSales) > 500,
          };
          await db
            .update(fkEarningsSubmissions)
            .set({ diffJson: JSON.stringify(diffObj) })
            .where(eq(fkEarningsSubmissions.id, sub.id));
        } catch {
          hasPortalData = false;
        }
      } else {
        try {
          const parsed = JSON.parse(sub.diffJson);
          portalNetSales = Number(parsed.nextonNetSales || 0);
          portalBankCash = Number(parsed.nextonBankCash || 0);
          portalActualEarnings = Number(parsed.nextonActualEarnings || 0);
          hasPortalData = portalNetSales !== 0 || portalBankCash !== 0 || portalActualEarnings !== 0;
        } catch {
          hasPortalData = false;
        }
      }

      const deltaNetSales = Number((sub.netSales - portalNetSales).toFixed(2));
      const deltaBankSettlement = Number((sub.bankSettlement - portalBankCash).toFixed(2));
      const deltaEarnings = Number((sub.netEarnings - portalActualEarnings).toFixed(2));

      let matchStatus: "exact" | "minor" | "mismatch" | "no_portal" = "no_portal";
      if (hasPortalData) {
        const absBank = Math.abs(deltaBankSettlement);
        if (absBank <= 100) matchStatus = "exact";
        else if (absBank <= 2500) matchStatus = "minor";
        else matchStatus = "mismatch";
      }

      reconciliation.push({
        id: sub.id,
        periodMonth: sub.periodMonth,
        submittedByLabel: sub.submittedByLabel,
        sellerHub: {
          grossUnits: sub.grossUnits,
          grossSales: sub.grossSales,
          returnsUnits: sub.returnsUnits,
          returnsAndCancellations: sub.returnsAndCancellations,
          netUnits: sub.netUnits,
          netSales: sub.netSales,
          feesAndCosts: sub.feesAndCosts,
          taxes: sub.taxes,
          rewardsAndSpf: sub.rewardsAndSpf,
          bankSettlement: sub.bankSettlement,
          inputTaxCredits: sub.inputTaxCredits,
          netEarnings: sub.netEarnings,
        },
        portal: {
          hasPortalData,
          netSales: portalNetSales,
          bankCash: portalBankCash,
          actualEarnings: portalActualEarnings,
        },
        delta: {
          netSales: deltaNetSales,
          bankSettlement: deltaBankSettlement,
          netEarnings: deltaEarnings,
        },
        matchStatus,
      });
    }

    // Overall rollup totals
    const overall = reconciliation.reduce(
      (acc, r) => ({
        monthsCount: acc.monthsCount + 1,
        shGrossSales: acc.shGrossSales + r.sellerHub.grossSales,
        shReturns: acc.shReturns + r.sellerHub.returnsAndCancellations,
        shNetSales: acc.shNetSales + r.sellerHub.netSales,
        shFees: acc.shFees + r.sellerHub.feesAndCosts,
        shBankSettlement: acc.shBankSettlement + r.sellerHub.bankSettlement,
        shItc: acc.shItc + r.sellerHub.inputTaxCredits,
        shNetEarnings: acc.shNetEarnings + r.sellerHub.netEarnings,
        ptNetSales: acc.ptNetSales + r.portal.netSales,
        ptBankCash: acc.ptBankCash + r.portal.bankCash,
        ptActualEarnings: acc.ptActualEarnings + r.portal.actualEarnings,
      }),
      {
        monthsCount: 0,
        shGrossSales: 0,
        shReturns: 0,
        shNetSales: 0,
        shFees: 0,
        shBankSettlement: 0,
        shItc: 0,
        shNetEarnings: 0,
        ptNetSales: 0,
        ptBankCash: 0,
        ptActualEarnings: 0,
      }
    );

    // Build Cost Sheet lookup for live SKU snapshots
    const costMap = new Map<string, { name: string; landedUnit: number; hasCost: boolean }>();
    for (const c of costRows) {
      const k = norm(c.sku);
      if (!k || costMap.has(k)) continue;
      const rawProd = Number(c.productCost || 0);
      const baseUnit = c.isCostWithGst && c.purchaseGstPct > 0
        ? rawProd / (1 + c.purchaseGstPct / 100)
        : rawProd;
      const extra = Number(c.freightIn || 0) + Number(c.labourCost || 0) + Number(c.otherCost || 0);
      costMap.set(k, {
        name: c.productName || "",
        landedUnit: Number((baseUnit + Number(c.packagingCost || 0) + extra).toFixed(2)),
        hasCost: rawProd > 0,
      });
    }

    // Aggregate SKU snapshots across all submissions by (periodMonth, sku)
    const skuMerged = skuSnaps.map((s) => {
      const c = costMap.get(norm(s.sku));
      const hasCost = Boolean(c?.hasCost);
      const cogs = hasCost && c ? c.landedUnit * Math.max(0, s.netUnits || s.grossUnits) : s.cogsEstimated;
      const preCogs = s.netEarnings || s.bankSettlement;
      const netProfit = cogs !== null && cogs !== undefined ? preCogs - cogs : s.netProfitEstimated;
      const statusLabel =
        netProfit !== null && netProfit !== undefined
          ? netProfit >= 0
            ? "profit"
            : "loss"
          : preCogs < 0
          ? "definite_loss"
          : "needs_cost";
      return {
        ...s,
        productName: c?.name || "",
        hasCost,
        cogsCalculated: cogs ?? null,
        netProfitCalculated: netProfit ?? null,
        statusLabel,
      };
    });

    return NextResponse.json({
      ok: true,
      overall,
      reconciliation,
      skuSnapshots: skuMerged,
      reports,
      reportCounts: {
        pending: reports.filter((r) => r.status === "pending").length,
        approved: reports.filter((r) => r.status === "approved").length,
        rejected: reports.filter((r) => r.status === "rejected").length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Extension Hub data" },
      { status: 500 }
    );
  }
}
