import { NextResponse } from "next/server";
import { and, eq, desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { uploadBatches, orders, settlements, adsReports, fkAccountAdjustments, fkAdOrders, fkOfficialPnlBatches, skuCosts } from "@/db/schema";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");

    const db = getDb();
    if (!accountId) {
      const batches = await db
        .select()
        .from(uploadBatches)
        .orderBy(desc(uploadBatches.uploadedAt));
      return NextResponse.json({ batches, coverage: null });
    }

    const [batches, orderMonthsRows, settleMonthsRows, adMonthsRows, officialRows, costStatRows, adjStatRows, stateStatRows, adOrdersStatRows] = await Promise.all([
      db
        .select()
        .from(uploadBatches)
        .where(eq(uploadBatches.accountId, accountId))
        .orderBy(desc(uploadBatches.uploadedAt)),
      db
        .select({
          mo: sql<string>`substr(${orders.orderDate}, 1, 7)`,
          cnt: sql<number>`count(*)`,
        })
        .from(orders)
        .where(and(eq(orders.accountId, accountId), sql`length(${orders.orderDate}) >= 7`))
        .groupBy(sql`substr(${orders.orderDate}, 1, 7)`)
        .catch(() => [] as { mo: string; cnt: number }[]),
      db
        .select({
          mo: sql<string>`substr(${settlements.settlementDate}, 1, 7)`,
          cnt: sql<number>`count(*)`,
        })
        .from(settlements)
        .where(and(eq(settlements.accountId, accountId), sql`length(${settlements.settlementDate}) >= 7`))
        .groupBy(sql`substr(${settlements.settlementDate}, 1, 7)`)
        .catch(() => [] as { mo: string; cnt: number }[]),
      db
        .select({
          mo: sql<string>`substr(${adsReports.reportDate}, 1, 7)`,
          cnt: sql<number>`count(*)`,
        })
        .from(adsReports)
        .where(and(eq(adsReports.accountId, accountId), sql`length(${adsReports.reportDate}) >= 7`))
        .groupBy(sql`substr(${adsReports.reportDate}, 1, 7)`)
        .catch(() => [] as { mo: string; cnt: number }[]),
      db
        .select({ periodMonth: fkOfficialPnlBatches.periodMonth })
        .from(fkOfficialPnlBatches)
        .where(eq(fkOfficialPnlBatches.accountId, accountId))
        .catch(() => [] as { periodMonth: string }[]),
      db
        .select({
          totalSkus: sql<number>`count(distinct upper(${skuCosts.sku}))`,
          costedSkus: sql<number>`count(distinct CASE WHEN ${skuCosts.productCost} > 0 THEN upper(${skuCosts.sku}) END)`,
        })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId))
        .catch(() => [] as { totalSkus: number; costedSkus: number }[]),
      db
        .select({ cnt: sql<number>`count(*)` })
        .from(fkAccountAdjustments)
        .where(eq(fkAccountAdjustments.accountId, accountId))
        .catch(() => [] as { cnt: number }[]),
      db
        .select({ cnt: sql<number>`count(*)` })
        .from(orders)
        .where(and(eq(orders.accountId, accountId), sql`${orders.state} IS NOT NULL AND ${orders.state} != ''`))
        .catch(() => [] as { cnt: number }[]),
      db
        .select({ cnt: sql<number>`count(*)` })
        .from(fkAdOrders)
        .where(eq(fkAdOrders.accountId, accountId))
        .catch(() => [] as { cnt: number }[]),
    ]);

    const coverage = {
      orderMonths: orderMonthsRows.map((r) => ({ month: String(r.mo), count: Number(r.cnt || 0) })),
      settlementMonths: settleMonthsRows.map((r) => ({ month: String(r.mo), count: Number(r.cnt || 0) })),
      adMonths: adMonthsRows.map((r) => ({ month: String(r.mo), count: Number(r.cnt || 0) })),
      officialPnlMonths: officialRows.map((r) => r.periodMonth),
      totalCostSkus: Number(costStatRows[0]?.totalSkus ?? 0),
      costedSkus: Number(costStatRows[0]?.costedSkus ?? 0),
      adjustmentRows: Number(adjStatRows[0]?.cnt ?? 0),
      ordersWithState: Number(stateStatRows[0]?.cnt ?? 0),
      adOrderRows: Number(adOrdersStatRows[0]?.cnt ?? 0),
    };

    return NextResponse.json({ batches, coverage });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load batches" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const accountId = searchParams.get("accountId");
    const reset = searchParams.get("reset") === "true";

    const db = getDb();
    if (reset && accountId) {
      await Promise.all([
        db.delete(orders).where(eq(orders.accountId, accountId)),
        db.delete(settlements).where(eq(settlements.accountId, accountId)),
        db.delete(adsReports).where(eq(adsReports.accountId, accountId)),
        db.delete(fkAccountAdjustments).where(eq(fkAccountAdjustments.accountId, accountId)),
        db.delete(fkAdOrders).where(eq(fkAdOrders.accountId, accountId)),
        db.delete(uploadBatches).where(eq(uploadBatches.accountId, accountId)),
      ]);
      invalidateAccountRawCache(accountId);
      return NextResponse.json({ ok: true, reset: true });
    }

    if (!id) {
      return NextResponse.json({ error: "Missing batch id" }, { status: 400 });
    }
    await db.delete(uploadBatches).where(eq(uploadBatches.id, id));
    invalidateAccountRawCache(accountId ?? undefined);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete batch" },
      { status: 500 }
    );
  }
}
