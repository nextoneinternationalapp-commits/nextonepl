import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { amzAccounts } from "@/db/schema";
import { computeAmazonPnl } from "@/lib/amazon/pnl-engine";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedAccountId = searchParams.get("accountId");
    const month = searchParams.get("month") || "all";

    const auth = await resolveAuthorizedAmzAccount(req, requestedAccountId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const [acc] = await db.select().from(amzAccounts).where(eq(amzAccounts.id, auth.accountId));
    const pnl = await computeAmazonPnl(auth.accountId, month);

    let profitableCount = 0;
    let lossCount = 0;
    let missingCostCount = 0;

    const metrics = pnl.rows.map((r) => {
      const denomUnits = Math.max(1, r.unitsSold - r.unitsReturned || r.unitsSold || 1);
      const referralFeePctEst = r.grossSales > 0 ? (r.referralFee / r.grossSales) * 100 : 8;
      const fixedFeesPerUnit = (r.closingFee + r.shippingFee + r.fbaFee) / denomUnits;
      const adsPerUnit = r.adsCost / denomUnits;
      const feesTotal = r.referralFee + r.closingFee + r.shippingFee + r.fbaFee;

      let status: "profit" | "loss" | "missing_cost" = "missing_cost";
      if (!r.hasCost || r.netPnl === null) {
        missingCostCount++;
      } else if (r.netPnl >= 0) {
        status = "profit";
        profitableCount++;
      } else {
        status = "loss";
        lossCount++;
      }

      return {
        sku: r.sku,
        asin: r.asin,
        productName: r.productName,
        fulfilmentType: r.fulfilmentType,
        unitsSold: r.unitsSold,
        unitsReturned: r.unitsReturned,
        returnRatePct: Number(r.returnRatePct.toFixed(1)),
        grossSales: Number(r.grossSales.toFixed(2)),
        netSales: Number(r.netSales.toFixed(2)),
        settlement: Number(r.settlement.toFixed(2)),
        feesTotal: Number(feesTotal.toFixed(2)),
        adsCost: Number(r.adsCost.toFixed(2)),
        cogs: r.cogs !== null ? Number(r.cogs.toFixed(2)) : null,
        avgSellingPrice: Number(r.avgSellingPrice.toFixed(2)),
        netPnl: r.netPnl !== null ? Number(r.netPnl.toFixed(2)) : null,
        netPnlPerUnit: r.netPnlPerUnit !== null ? Number(r.netPnlPerUnit.toFixed(2)) : null,
        marginPct: r.marginPct !== null ? Number(r.marginPct.toFixed(1)) : null,
        breakEvenPrice: r.breakEvenPrice,
        hasCost: r.hasCost,
        status,
        landedCostPerUnit: r.landedCostPerUnit !== null ? Number(r.landedCostPerUnit.toFixed(2)) : null,
        sellingGstPct: r.sellingGstPct,
        referralFeePctEst: Number(referralFeePctEst.toFixed(1)),
        fixedFeePerUnitEst: Number(fixedFeesPerUnit.toFixed(2)),
        adsPerUnitEst: Number(adsPerUnit.toFixed(2)),
      };
    });

    return NextResponse.json({
      ok: true,
      account: acc ? { id: acc.id, name: acc.name, sellerId: acc.sellerId, lastSyncedAt: acc.lastSyncedAt } : null,
      month,
      availableMonths: pnl.availableMonths,
      profitStatus: pnl.profitStatus,
      syncChecklist: pnl.syncChecklist,
      counts: { profitableCount, lossCount, missingCostCount, totalSkus: metrics.length },
      summary: pnl.summary,
      metrics,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load SKU metrics" },
      { status: 500 }
    );
  }
}
