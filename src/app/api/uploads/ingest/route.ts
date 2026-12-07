import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  uploadBatches,
  orders,
  settlements,
  adsReports,
  skuCosts,
} from "@/db/schema";
import type {
  NormalizedOrder,
  NormalizedSettlement,
  NormalizedAd,
  NormalizedCost,
} from "@/lib/flipkart-parser";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const uploadType = String(body.uploadType ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const batchId = String(body.batchId ?? crypto.randomUUID());
    const totalRows = Number(body.totalRows ?? 0);
    const isFirstChunk = Boolean(body.isFirstChunk);

    if (!accountId || !uploadType || !fileName) {
      return NextResponse.json(
        { error: "accountId, uploadType, and fileName are required" },
        { status: 400 }
      );
    }

    const db = getDb();

    // Helper: auto-register any new SKUs into sku_costs with productCost=0
    const ensureSkusInCostSheet = async (skuNames: string[]) => {
      const unique = Array.from(
        new Set(skuNames.map((s) => s.trim()).filter(Boolean))
      );
      if (unique.length === 0) return;
      const existing = await db
        .select({ sku: skuCosts.sku })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId));
      const existingSet = new Set(existing.map((e) => e.sku.toLowerCase()));
      const missing = unique.filter((s) => !existingSet.has(s.toLowerCase()));
      if (missing.length === 0) return;
      const now = new Date();
      const rowsToInsert = missing.map((sku) => ({
        id: crypto.randomUUID(),
        accountId,
        sku,
        productName: null,
        productCost: 0,
        packagingCost: 0,
        sellingGstPct: 18,
        purchaseGstPct: 18,
        packagingGstPct: 18,
        isCostWithGst: false,
        returnLossPct: 0,
        rtoPackagingLoss: 0,
        actualWeightGrams: 500,
        updatedAt: now,
      }));
      for (let i = 0; i < rowsToInsert.length; i += 200) {
        await db.insert(skuCosts).values(rowsToInsert.slice(i, i + 200));
      }
    };

    // Duplicate-safe Order upsert by orderItemId (merges Order.xlsx + Payment.xlsx cleanly)
    const upsertOrders = async (incoming: NormalizedOrder[]) => {
      if (incoming.length === 0) return;
      const existingRows = await db
        .select()
        .from(orders)
        .where(eq(orders.accountId, accountId));
      const existingMap = new Map(
        existingRows.map((r) => [r.orderItemId, r])
      );

      const toInsert: (typeof orders.$inferInsert)[] = [];
      const toUpdate: { id: string; patch: Partial<typeof orders.$inferInsert> }[] = [];

      for (const o of incoming) {
        const prev = existingMap.get(o.orderItemId);
        if (!prev) {
          const row: typeof orders.$inferInsert = {
            id: crypto.randomUUID(),
            accountId,
            batchId,
            orderId: o.orderId,
            orderItemId: o.orderItemId,
            sku: o.sku,
            orderDate: o.orderDate,
            status: o.status,
            quantity: o.quantity,
            grossSales: o.grossSales,
            returnSales: o.returnSales,
            offerAmount: o.offerAmount,
            sellerOfferShare: o.sellerOfferShare,
            fulfilmentSource: o.fulfilmentSource,
            state: o.state,
            pincode: o.pincode,
            rawJson: null,
          };
          toInsert.push(row);
          existingMap.set(o.orderItemId, row as (typeof existingRows)[number]);
        } else {
          const preferStatus =
            o.status.toUpperCase() === "RTO" ||
            o.status.toUpperCase() === "CANCELLED"
              ? o.status
              : prev.status === "DELIVERED" && o.status !== "DELIVERED"
              ? o.status
              : prev.status;

          toUpdate.push({
            id: prev.id,
            patch: {
              status: preferStatus,
              grossSales: o.grossSales > 0 ? o.grossSales : prev.grossSales,
              returnSales: o.returnSales > 0 ? o.returnSales : prev.returnSales,
              offerAmount: Math.max(prev.offerAmount, o.offerAmount),
              sellerOfferShare: Math.max(
                prev.sellerOfferShare,
                o.sellerOfferShare
              ),
              fulfilmentSource: o.fulfilmentSource || prev.fulfilmentSource,
              state: o.state || prev.state,
              pincode: o.pincode || prev.pincode,
            },
          });
        }
      }

      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(orders).values(toInsert.slice(i, i + 200));
      }
      for (let i = 0; i < toUpdate.length; i += 100) {
        const slice = toUpdate.slice(i, i + 100);
        if (slice.length > 0) {
          await db.batch(
            slice.map((u) =>
              db.update(orders).set(u.patch).where(eq(orders.id, u.id))
            ) as unknown as Parameters<typeof db.batch>[0]
          );
        }
      }
      await ensureSkusInCostSheet(incoming.map((o) => o.sku));
    };

    // Duplicate-safe Settlement insert (allows multiple distinct events per orderItemId, blocks exact re-uploads)
    const insertUniqueSettlements = async (incoming: NormalizedSettlement[]) => {
      if (incoming.length === 0) return;
      const existingRows = await db
        .select({
          orderItemId: settlements.orderItemId,
          settlementDate: settlements.settlementDate,
          settlementValue: settlements.settlementValue,
          claimPayment: settlements.claimPayment,
        })
        .from(settlements)
        .where(eq(settlements.accountId, accountId));

      const sigSet = new Set(
        existingRows.map(
          (r) =>
            `${r.orderItemId}|${r.settlementDate ?? ""}|${r.settlementValue}|${r.claimPayment}`
        )
      );

      const toInsert: (typeof settlements.$inferInsert)[] = [];
      for (const s of incoming) {
        const sig = `${s.orderItemId}|${s.settlementDate ?? ""}|${s.settlementValue}|${s.claimPayment}`;
        if (sigSet.has(sig)) continue;
        sigSet.add(sig);
        toInsert.push({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          orderItemId: s.orderItemId,
          orderId: s.orderId,
          settlementDate: s.settlementDate,
          settlementValue: s.settlementValue,
          marketplaceFee: s.marketplaceFee,
          commissionFee: s.commissionFee,
          fixedFee: s.fixedFee,
          collectionFee: s.collectionFee,
          shippingFee: s.shippingFee,
          reverseShippingFee: s.reverseShippingFee,
          gstOnFees: s.gstOnFees,
          tcs: s.tcs,
          tds: s.tds,
          claimPayment: s.claimPayment,
          chargedWeightGrams: s.chargedWeightGrams,
          rawJson: null,
        });
      }

      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(settlements).values(toInsert.slice(i, i + 200));
      }
    };

    if (isFirstChunk) {
      await db.insert(uploadBatches).values({
        id: batchId,
        accountId,
        uploadType,
        fileName,
        rowCount: totalRows,
        status: "completed",
        uploadedAt: new Date(),
      });
    }

    if (uploadType === "orders" && Array.isArray(body.orders)) {
      await upsertOrders(body.orders as NormalizedOrder[]);
    }

    if (uploadType === "payments") {
      if (Array.isArray(body.salesOrders) && body.salesOrders.length > 0) {
        await upsertOrders(body.salesOrders as NormalizedOrder[]);
      }
      if (Array.isArray(body.settlements) && body.settlements.length > 0) {
        await insertUniqueSettlements(
          body.settlements as NormalizedSettlement[]
        );
      }
    }

    if (uploadType === "ads" && Array.isArray(body.ads)) {
      const existingAds = await db
        .select({
          reportType: adsReports.reportType,
          campaignName: adsReports.campaignName,
          sku: adsReports.sku,
          reportDate: adsReports.reportDate,
          adSpend: adsReports.adSpend,
        })
        .from(adsReports)
        .where(eq(adsReports.accountId, accountId));

      const adSigSet = new Set(
        existingAds.map(
          (a) =>
            `${a.reportType}|${a.campaignName ?? ""}|${a.sku ?? ""}|${a.reportDate ?? ""}|${a.adSpend}`
        )
      );

      const list: (typeof adsReports.$inferInsert)[] = [];
      for (const a of body.ads as NormalizedAd[]) {
        const sig = `${a.reportType}|${a.campaignName ?? ""}|${a.sku ?? ""}|${a.reportDate ?? ""}|${a.adSpend}`;
        if (adSigSet.has(sig)) continue;
        adSigSet.add(sig);
        list.push({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          reportType: a.reportType,
          campaignName: a.campaignName,
          sku: a.sku,
          reportDate: a.reportDate,
          views: a.views,
          clicks: a.clicks,
          unitsSold: a.unitsSold,
          adSpend: a.adSpend,
          adRevenue: a.adRevenue,
          adGstCredit: a.adGstCredit,
          rawJson: null,
        });
      }
      for (let i = 0; i < list.length; i += 200) {
        await db.insert(adsReports).values(list.slice(i, i + 200));
      }
    }

    if (uploadType === "cost_sheet" && Array.isArray(body.costs)) {
      const now = new Date();
      const incoming = body.costs as NormalizedCost[];
      const existingRows = await db
        .select({ id: skuCosts.id, sku: skuCosts.sku })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId));
      const existingMap = new Map(
        existingRows.map((r) => [r.sku.toLowerCase(), r.id])
      );

      const toInsert: (typeof skuCosts.$inferInsert)[] = [];
      const toUpdate: { id: string; data: NormalizedCost }[] = [];

      for (const c of incoming) {
        const existingId = existingMap.get(c.sku.toLowerCase());
        if (existingId) {
          toUpdate.push({ id: existingId, data: c });
        } else {
          toInsert.push({
            id: crypto.randomUUID(),
            accountId,
            ...c,
            updatedAt: now,
          });
          existingMap.set(c.sku.toLowerCase(), "pending");
        }
      }

      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(skuCosts).values(toInsert.slice(i, i + 200));
      }

      for (let i = 0; i < toUpdate.length; i += 100) {
        const slice = toUpdate.slice(i, i + 100);
        if (slice.length > 0) {
          await db.batch(
            slice.map((u) =>
              db
                .update(skuCosts)
                .set({ ...u.data, updatedAt: now })
                .where(eq(skuCosts.id, u.id))
            ) as unknown as Parameters<typeof db.batch>[0]
          );
        }
      }
    }

    return NextResponse.json({ ok: true, batchId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ingest failed" },
      { status: 500 }
    );
  }
}
