import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzUploadBatches,
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzSkuCosts,
  amzInventoryLedger,
} from "@/db/schema";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const uploadType = String(body.uploadType ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const fileHash = body.fileHash ? String(body.fileHash) : null;
    const isFinalChunk = body.isFinalChunk !== false;
    if (!accountId || !uploadType) {
      return NextResponse.json({ error: "Missing accountId or uploadType" }, { status: 400 });
    }

    const db = getDb();
    const now = new Date();
    let inserted = 0;

    if (uploadType === "settlement" && Array.isArray(body.settlementLines)) {
      const rows = body.settlementLines.map((l: Record<string, unknown>) => ({
        id: crypto.randomUUID(),
        accountId,
        settlementId: String(l.settlementId ?? "UNKNOWN"),
        depositDate: l.depositDate ? String(l.depositDate) : null,
        postedDate: l.postedDate ? String(l.postedDate) : null,
        transactionType: l.transactionType ? String(l.transactionType) : null,
        orderId: l.orderId ? String(l.orderId) : null,
        sku: l.sku ? String(l.sku) : null,
        amountType: String(l.amountType ?? ""),
        amountDescription: String(l.amountDescription ?? ""),
        bucket: String(l.bucket ?? "unmapped"),
        amount: Number(l.amount ?? 0),
        quantity: Number(l.quantity ?? 0),
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(amzSettlementLines).values(rows.slice(i, i + 200));
      }
      inserted = rows.length;
    } else if (uploadType === "orders" && Array.isArray(body.orders)) {
      const rows = body.orders.map((o: Record<string, unknown>) => ({
        id: crypto.randomUUID(),
        accountId,
        orderId: String(o.orderId ?? ""),
        sku: String(o.sku ?? ""),
        asin: o.asin ? String(o.asin) : null,
        orderDate: o.orderDate ? String(o.orderDate) : null,
        status: String(o.status ?? "Shipped"),
        fulfilmentChannel: String(o.fulfilmentChannel ?? "FBA"),
        quantity: Number(o.quantity ?? 1),
        itemPrice: Number(o.itemPrice ?? 0),
        state: o.state ? String(o.state) : null,
        city: o.city ? String(o.city) : null,
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(amzOrders).values(rows.slice(i, i + 200));
      }
      inserted = rows.length;
    } else if (uploadType === "returns" && Array.isArray(body.returns)) {
      const rows = body.returns.map((r: Record<string, unknown>) => ({
        id: crypto.randomUUID(),
        accountId,
        orderId: String(r.orderId ?? ""),
        sku: String(r.sku ?? ""),
        returnDate: r.returnDate ? String(r.returnDate) : null,
        quantity: Number(r.quantity ?? 1),
        reason: r.reason ? String(r.reason) : null,
        status: r.status ? String(r.status) : null,
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(amzReturns).values(rows.slice(i, i + 200));
      }
      inserted = rows.length;
    } else if (uploadType === "ads" && Array.isArray(body.ads)) {
      const rows = body.ads.map((a: Record<string, unknown>) => ({
        id: crypto.randomUUID(),
        accountId,
        reportDate: a.reportDate ? String(a.reportDate) : null,
        campaignName: a.campaignName ? String(a.campaignName) : null,
        sku: a.sku ? String(a.sku) : null,
        impressions: Number(a.impressions ?? 0),
        clicks: Number(a.clicks ?? 0),
        orders: Number(a.orders ?? 0),
        adSpend: Number(a.adSpend ?? 0),
        adSales: Number(a.adSales ?? 0),
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(amzAds).values(rows.slice(i, i + 200));
      }
      inserted = rows.length;
    } else if ((uploadType === "inventory" || uploadType === "business") && Array.isArray(body.ledger)) {
      const rows = body.ledger.map((l: Record<string, unknown>) => ({
        id: crypto.randomUUID(),
        accountId,
        sku: String(l.sku ?? ""),
        asin: l.asin ? String(l.asin) : null,
        fnsku: l.fnsku ? String(l.fnsku) : null,
        availableQty: Number(l.availableQty ?? 0),
        fcTransferQty: Number(l.fcTransferQty ?? 0),
        fcProcessingQty: Number(l.fcProcessingQty ?? 0),
        customerDamagedQty: Number(l.customerDamagedQty ?? 0),
        warehouseDamagedQty: Number(l.warehouseDamagedQty ?? 0),
        unfulfillableQty: Number(l.unfulfillableQty ?? 0),
        storageFeeEst: Number(l.storageFeeEst ?? 0),
        reimbursedQty: Number(l.reimbursedQty ?? 0),
        reimbursedAmount: Number(l.reimbursedAmount ?? 0),
        sessions: Number(l.sessions ?? 0),
        buyBoxPct: Number(l.buyBoxPct ?? 0),
        unitSessionPct: Number(l.unitSessionPct ?? 0),
        updatedAt: now,
      }));
      for (let i = 0; i < rows.length; i += 200) {
        await db.insert(amzInventoryLedger).values(rows.slice(i, i + 200));
      }
      inserted = rows.length;
    } else if (uploadType === "cost_sheet" && Array.isArray(body.costs)) {
      const existing = await db.select().from(amzSkuCosts).where(eq(amzSkuCosts.accountId, accountId));
      const key = (s: string, vf?: string | null, vt?: string | null) => `${s.toLowerCase()}|${vf ?? ""}|${vt ?? ""}`;
      const map = new Map(existing.map((e) => [key(e.sku, e.validFrom, e.validTo), e.id]));
      const toInsert: (typeof amzSkuCosts.$inferInsert)[] = [];
      for (const c of body.costs as Record<string, unknown>[]) {
        const sku = String(c.sku ?? "").trim();
        if (!sku) continue;
        const vf = c.validFrom ? String(c.validFrom) : null;
        const vt = c.validTo ? String(c.validTo) : null;
        if (!map.has(key(sku, vf, vt))) {
          toInsert.push({
            id: crypto.randomUUID(),
            accountId,
            sku,
            asin: c.asin ? String(c.asin) : null,
            productName: c.productName ? String(c.productName) : null,
            fulfilmentType: String(c.fulfilmentType ?? "FBA"),
            productCost: Number(c.productCost ?? 0),
            packagingCost: Number(c.packagingCost ?? 0),
            freightIn: Number(c.freightIn ?? 0),
            labourCost: Number(c.labourCost ?? 0),
            otherCost: Number(c.otherCost ?? 0),
            sellingGstPct: Number(c.sellingGstPct ?? 18),
            purchaseGstPct: Number(c.purchaseGstPct ?? 18),
            packagingGstPct: Number(c.packagingGstPct ?? 18),
            isCostWithGst: Boolean(c.isCostWithGst ?? false),
            returnLossPct: Number(c.returnLossPct ?? 0),
            rtoPackagingLoss: Number(c.rtoPackagingLoss ?? 0),
            validFrom: vf,
            validTo: vt,
            updatedAt: now,
          });
          map.set(key(sku, vf, vt), "pending");
        }
      }
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(amzSkuCosts).values(toInsert.slice(i, i + 200));
      }
      inserted = toInsert.length;
    }

    if (isFinalChunk) {
      await db.insert(amzUploadBatches).values({
        id: crypto.randomUUID(),
        accountId,
        uploadType,
        fileName: fileName || `${uploadType}.csv`,
        fileHash,
        rowCount: Number(body.totalRows ?? inserted),
        status: "processed",
        metaJson: body.meta ? JSON.stringify(body.meta) : null,
        uploadedAt: now,
      });
    }

    return NextResponse.json({ ok: true, inserted });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
