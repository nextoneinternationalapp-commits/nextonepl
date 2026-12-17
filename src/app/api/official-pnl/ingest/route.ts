import { NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { getDb } from "@/db";
import {
  fkOfficialPnlBatches,
  fkOfficialPnlSummaries,
  fkOfficialPnlSkus,
  fkOfficialPnlOrders,
} from "@/db/schema";
import type {
  ParsedOfficialSummary,
  ParsedOfficialSkuRow,
  ParsedOfficialOrderRow,
} from "@/lib/official-pnl-parser";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const batchId = String(body.batchId ?? "").trim();
    const periodMonth = String(body.periodMonth ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const fileHash = body.fileHash ? String(body.fileHash) : null;
    const isFirstChunk = body.isFirstChunk === true;
    const isFinalChunk = body.isFinalChunk === true;

    if (!accountId || !batchId || !periodMonth) {
      return NextResponse.json({ error: "Missing accountId, batchId, or periodMonth" }, { status: 400 });
    }

    const db = getDb();

    if (isFirstChunk) {
      if (fileHash) {
        const dup = await db
          .select({ id: fkOfficialPnlBatches.id, fileName: fkOfficialPnlBatches.fileName })
          .from(fkOfficialPnlBatches)
          .where(and(eq(fkOfficialPnlBatches.accountId, accountId), eq(fkOfficialPnlBatches.fileHash, fileHash)))
          .limit(1);
        if (dup.length > 0 && !body.replaceExisting) {
          return NextResponse.json({ duplicate: true, existingFile: dup[0].fileName });
        }
      }

      // Replace only this month cleanly so re-downloading an updated P&L report never creates duplicate rows
      await db.batch([
        db.delete(fkOfficialPnlOrders).where(and(eq(fkOfficialPnlOrders.accountId, accountId), eq(fkOfficialPnlOrders.periodMonth, periodMonth))),
        db.delete(fkOfficialPnlSkus).where(and(eq(fkOfficialPnlSkus.accountId, accountId), eq(fkOfficialPnlSkus.periodMonth, periodMonth))),
        db.delete(fkOfficialPnlSummaries).where(and(eq(fkOfficialPnlSummaries.accountId, accountId), eq(fkOfficialPnlSummaries.periodMonth, periodMonth))),
        db.delete(fkOfficialPnlBatches).where(and(eq(fkOfficialPnlBatches.accountId, accountId), eq(fkOfficialPnlBatches.periodMonth, periodMonth))),
      ]);

      const summary = body.summary as ParsedOfficialSummary | undefined;
      if (summary) {
        const { periodMonth: _pm, periodStart: _ps, periodEnd: _pe, generatedOn: _go, ...rest } = summary;
        await db.insert(fkOfficialPnlSummaries).values({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          periodMonth,
          ...rest,
        });
      }
    }

    if (Array.isArray(body.skuRows) && body.skuRows.length > 0) {
      const rows = (body.skuRows as ParsedOfficialSkuRow[]).map((r) => ({
        id: crypto.randomUUID(),
        accountId,
        batchId,
        periodMonth,
        ...r,
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(fkOfficialPnlSkus).values(rows.slice(i, i + 200));
      }
    }

    if (Array.isArray(body.orderRows) && body.orderRows.length > 0) {
      const rows = (body.orderRows as ParsedOfficialOrderRow[]).map((o) => ({
        id: crypto.randomUUID(),
        accountId,
        batchId,
        periodMonth,
        orderDate: o.orderDate,
        orderId: o.orderId,
        orderItemId: o.orderItemId,
        sku: o.sku,
        fulfillmentType: o.fulfillmentType,
        channel: o.channel,
        paymentMode: o.paymentMode,
        orderStatus: o.orderStatus,
        grossUnits: o.grossUnits,
        rtoUnits: o.rtoUnits,
        rvpUnits: o.rvpUnits,
        cancelledUnits: o.cancelledUnits,
        netUnits: o.netUnits,
        orderItemValue: o.orderItemValue,
        fsp: o.fsp,
        estimatedNetSales: o.estimatedNetSales,
        accountedNetSales: o.accountedNetSales,
        accountedGrossSaleValue: o.accountedGrossSaleValue,
        sellerFundedDiscount: o.sellerFundedDiscount,
        customerAddons: o.customerAddons,
        totalCustomerDiscount: o.totalCustomerDiscount,
        totalExpenses: o.totalExpenses,
        mpFeesOnly: o.mpFeesOnly,
        taxGst: o.taxGst,
        taxTcs: o.taxTcs,
        taxTds: o.taxTds,
        spfPayout: o.spfPayout,
        rewards: o.rewards,
        bankSettlementProjected: o.bankSettlementProjected,
        itcGstTcs: o.itcGstTcs,
        itcTds: o.itcTds,
        netEarnings: o.netEarnings,
        amountSettled: o.amountSettled,
        amountPending: o.amountPending,
        transactionsJson: o.transactions?.length ? JSON.stringify(o.transactions) : null,
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(fkOfficialPnlOrders).values(rows.slice(i, i + 200));
      }
    }

    if (isFinalChunk) {
      await db.insert(fkOfficialPnlBatches).values({
        id: batchId,
        accountId,
        periodMonth,
        periodStart: String(body.periodStart ?? `${periodMonth}-01`),
        periodEnd: String(body.periodEnd ?? `${periodMonth}-31`),
        generatedOn: body.generatedOn ? String(body.generatedOn) : null,
        fileName: fileName || `Flipkart_PNL_${periodMonth}.xlsx`,
        fileHash,
        skuRowCount: Number(body.skuRowCount ?? 0),
        orderRowCount: Number(body.orderRowCount ?? 0),
        uploadedAt: new Date(),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to ingest official P&L report" },
      { status: 500 }
    );
  }
}
