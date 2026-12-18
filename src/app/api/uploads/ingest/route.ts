import { NextResponse } from "next/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  uploadBatches,
  orders,
  settlements,
  adsReports,
  skuCosts,
  fkAccountAdjustments,
  fkAdOrders,
} from "@/db/schema";
import type {
  NormalizedOrder,
  NormalizedSettlement,
  NormalizedAd,
  NormalizedAdOrder,
  NormalizedCost,
  NormalizedAccountAdjustment,
} from "@/lib/flipkart-parser";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export const maxDuration = 60;

type ImportStats = {
  inserted: number;
  updated: number;
  skippedDuplicate: number;
  conflicts: number;
  warnings: string[];
};

const emptyStats = (): ImportStats => ({
  inserted: 0,
  updated: 0,
  skippedDuplicate: 0,
  conflicts: 0,
  warnings: [],
});

function mergeStats(a: ImportStats, b: ImportStats): ImportStats {
  return {
    inserted: a.inserted + b.inserted,
    updated: a.updated + b.updated,
    skippedDuplicate: a.skippedDuplicate + b.skippedDuplicate,
    conflicts: a.conflicts + b.conflicts,
    warnings: [...a.warnings, ...b.warnings].slice(0, 20),
  };
}

function normId(v: unknown) {
  return String(v ?? "").replace(/^"+|"+$/g, "").replace(/^OI:\s*/i, "").trim();
}
function normSku(v: unknown) {
  return String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();
}
function moneyKey(n: number) {
  return Number(n || 0).toFixed(2);
}
function settlementSig(s: { orderItemId: string; settlementDate?: string | null; settlementValue: number; saleAmount?: number | null; refundAmount?: number | null; totalOfferAmount?: number | null; claimPayment: number; marketplaceFee: number; shippingFee: number; tcs: number; tds: number }) {
  return [
    normId(s.orderItemId),
    s.settlementDate ?? "",
    moneyKey(s.settlementValue),
    moneyKey(s.saleAmount ?? 0),
    moneyKey(s.refundAmount ?? 0),
    moneyKey(s.totalOfferAmount ?? 0),
    moneyKey(s.claimPayment),
    moneyKey(s.marketplaceFee),
    moneyKey(s.shippingFee),
    moneyKey(s.tcs),
    moneyKey(s.tds),
  ].join("|");
}
function parseAdGroupKeyFromRaw(rawJson: string | null | undefined): string {
  if (!rawJson) return "";
  try {
    const parsed = JSON.parse(rawJson) as { adGroupKey?: string | null };
    return String(parsed?.adGroupKey ?? "").trim();
  } catch {
    return "";
  }
}

function adSig(a: {
  reportType: string;
  campaignName?: string | null;
  adGroupKey?: string | null;
  sku?: string | null;
  reportDate?: string | null;
  views?: number;
  clicks?: number;
  unitsSold?: number;
  adSpend: number;
  adRevenue?: number;
}, includeGroup = true) {
  return [
    a.reportType || "PLA",
    a.campaignName ?? "",
    includeGroup ? (a.adGroupKey ?? "") : "",
    normSku(a.sku ?? ""),
    a.reportDate ?? "",
    String(Math.round(Number(a.views ?? 0))),
    String(Math.round(Number(a.clicks ?? 0))),
    String(Math.round(Number(a.unitsSold ?? 0))),
    moneyKey(a.adSpend),
    moneyKey(a.adRevenue ?? 0),
  ].join("|");
}

function adOrderSig(a: {
  orderId: string;
  orderItemId?: string | null;
  campaignName?: string | null;
  sku?: string | null;
  fsn?: string | null;
  orderDate?: string | null;
}) {
  return [
    normId(a.orderId),
    normId(a.orderItemId ?? ""),
    String(a.campaignName ?? "").trim().toUpperCase(),
    normSku(a.sku ?? ""),
    String(a.fsn ?? "").trim().toUpperCase(),
    a.orderDate ?? "",
  ].join("|");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const uploadType = String(body.uploadType ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    let batchId = String(body.batchId ?? crypto.randomUUID());
    const totalRows = Number(body.totalRows ?? 0);
    const isFirstChunk = Boolean(body.isFirstChunk);
    const fileHash = typeof body.fileHash === "string" && body.fileHash ? String(body.fileHash) : null;
    const metaJson = typeof body.metaJson === "string" ? body.metaJson : (body.meta ? JSON.stringify(body.meta) : null);

    if (!accountId || !uploadType || !fileName) {
      return NextResponse.json(
        { error: "accountId, uploadType, and fileName are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const stats = emptyStats();
    let isEnrichingLegacyBatch = false;

    // Phase 1: exact-file fingerprint guard (content-based, filename-independent)
    if (isFirstChunk && fileHash) {
      const existing = await db
        .select({ id: uploadBatches.id, fileName: uploadBatches.fileName, uploadedAt: uploadBatches.uploadedAt, metaJson: uploadBatches.metaJson })
        .from(uploadBatches)
        .where(and(eq(uploadBatches.accountId, accountId), eq(uploadBatches.fileHash, fileHash), eq(uploadBatches.uploadType, uploadType)));
      if (existing.length > 0) {
        let shouldAllowFsnEnrich = false;
        if (uploadType === "orders") {
          try {
            const prevMeta = existing[0].metaJson ? JSON.parse(existing[0].metaJson) : {};
            const hasFsnMeta = Boolean(prevMeta?.fileMeta?.hasFsn);
            if (!hasFsnMeta) {
              const fsnCheck = await db
                .select({ id: orders.id })
                .from(orders)
                .where(and(eq(orders.accountId, accountId), eq(orders.batchId, existing[0].id), isNotNull(orders.fsn)))
                .limit(1);
              if (fsnCheck.length === 0) {
                shouldAllowFsnEnrich = true;
              }
            }
          } catch {
            // fallback to duplicate skip
          }
        }
        if (shouldAllowFsnEnrich) {
          batchId = existing[0].id;
          isEnrichingLegacyBatch = true;
        } else {
          return NextResponse.json({
            ok: true,
            duplicate: true,
            batchId: existing[0].id,
            message: `Duplicate file content skipped (already imported as "${existing[0].fileName}").`,
            stats: { ...emptyStats(), skippedDuplicate: totalRows || 1, warnings: ["Exact same file content was already imported for this account. Skipped to protect data accuracy (no data loss)."] },
          });
        }
      }
    }

    // cache existing cost SKUs per request (avoid repeated full-table scans per chunk)
    let knownCostSkus: Set<string> | null = null;
    const ensureSkusInCostSheet = async (skuNames: string[]) => {
      const unique = Array.from(new Set(skuNames.map((s) => String(s || "").trim()).filter(Boolean)));
      if (unique.length === 0) return;
      if (!knownCostSkus) {
        const existing = await db
          .select({ sku: skuCosts.sku })
          .from(skuCosts)
          .where(eq(skuCosts.accountId, accountId));
        knownCostSkus = new Set(existing.map((e) => normSku(e.sku)));
      }
      const missing = unique.filter((s) => !knownCostSkus!.has(normSku(s)));
      if (missing.length === 0) return;
      const now = new Date();
      const rowsToInsert = missing.map((sku) => ({
        id: crypto.randomUUID(),
        accountId,
        sku,
        productName: null,
        productCost: 0,
        packagingCost: 0,
        freightIn: 0,
        labourCost: 0,
        otherCost: 0,
        sellingGstPct: 18,
        purchaseGstPct: 18,
        packagingGstPct: 18,
        isCostWithGst: false,
        returnLossPct: 0,
        rtoPackagingLoss: 0,
        actualWeightGrams: null,
        validFrom: null,
        validTo: null,
        updatedAt: now,
      }));
      for (let i = 0; i < rowsToInsert.length; i += 30) {
        await db.insert(skuCosts).values(rowsToInsert.slice(i, i + 30)).onConflictDoNothing();
      }
      for (const m of missing) knownCostSkus.add(normSku(m));
    };

    // Phase 1: source-priority merge. Payments/sales report is money-truth for amounts; Orders is truth for status/dispatch identity.
    const upsertOrders = async (incoming: NormalizedOrder[], source: "orders" | "payments_sales") => {
      const st = emptyStats();
      if (incoming.length === 0) return st;

      // Dedupe inside this chunk first (keeps DB work small and prevents self-conflicts)
      const byId = new Map<string, NormalizedOrder>();
      for (const raw of incoming) {
        const orderItemId = normId(raw.orderItemId);
        if (!orderItemId) { st.skippedDuplicate++; continue; }
        const o = { ...raw, orderItemId, sku: String(raw.sku || "").trim() };
        const prev = byId.get(orderItemId);
        if (!prev) { byId.set(orderItemId, o); continue; }
        // merge within-chunk: prefer money-bearing record for payments, prefer statusful for orders
        const prevHasMoney = (prev.grossSales || 0) > 0 || Math.abs(prev.returnSales || 0) > 0;
        const nextHasMoney = (o.grossSales || 0) > 0 || Math.abs(o.returnSales || 0) > 0;
        const pickNext = source === "payments_sales" ? (nextHasMoney || !prevHasMoney) : (!prev.sku && !!o.sku);
        byId.set(orderItemId, {
          ...prev,
          ...o,
          sku: prev.sku || o.sku,
          fsn: prev.fsn || o.fsn || null,
          productTitle: prev.productTitle || o.productTitle || null,
          orderDate: prev.orderDate || o.orderDate,
          grossSales: (source === "payments_sales" ? (pickNext ? o.grossSales : prev.grossSales) : (prevHasMoney ? prev.grossSales : o.grossSales)),
          returnSales: (source === "payments_sales" ? (pickNext ? o.returnSales : prev.returnSales) : (Math.abs(prev.returnSales) > 0 ? prev.returnSales : o.returnSales)),
          status: (source === "orders" ? (o.status || prev.status) : (prev.status || o.status)),
          fulfilmentSource: prev.fulfilmentSource || o.fulfilmentSource,
          state: prev.state || o.state,
          pincode: prev.pincode || o.pincode,
        });
        st.skippedDuplicate++; // collapsed duplicate inside same chunk
      }
      const uniqueIncoming = Array.from(byId.values());
      const ids = uniqueIncoming.map((o) => o.orderItemId);

      // Fetch ONLY matching existing rows (indexed) instead of the whole account table
      const existingRows: (typeof orders.$inferSelect)[] = [];
      for (let i = 0; i < ids.length; i += 80) {
        const slice = ids.slice(i, i + 80);
        const rows = await db.select().from(orders).where(and(eq(orders.accountId, accountId), inArray(orders.orderItemId, slice)));
        existingRows.push(...rows);
      }
      const existingMap = new Map(existingRows.map((r) => [normId(r.orderItemId), r]));

      const toInsert: (typeof orders.$inferInsert)[] = [];
      const toUpdate: { id: string; patch: Partial<typeof orders.$inferInsert> }[] = [];

      for (const o of uniqueIncoming) {
        const prev = existingMap.get(o.orderItemId);
        if (!prev) {
          const row: typeof orders.$inferInsert = {
            id: crypto.randomUUID(),
            accountId,
            batchId,
            orderId: o.orderId,
            orderItemId: o.orderItemId,
            sku: o.sku,
            fsn: o.fsn ?? null,
            productTitle: o.productTitle ?? null,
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
          st.inserted++;
        } else {
          if (prev.sku && o.sku && normSku(prev.sku) !== normSku(o.sku)) {
            st.conflicts++;
            if (st.warnings.length < 20) st.warnings.push(`SKU conflict for ${o.orderItemId}: kept "${prev.sku}", saw "${o.sku}" (${source}).`);
          }
          const prevStatus = String(prev.status || "").toUpperCase();
          const nextStatus = String(o.status || "").toUpperCase();
          let mergedStatus = prev.status;
          if (source === "orders") {
            if (nextStatus === "RTO" || nextStatus === "CANCELLED" || nextStatus === "RETURNED" || nextStatus === "RETURN") mergedStatus = o.status;
            else if (nextStatus === "RETURN_REQUESTED" && (prevStatus === "DELIVERED" || prevStatus === "READY_TO_SHIP" || !prevStatus)) mergedStatus = o.status;
            else if (prevStatus === "READY_TO_SHIP" || !prevStatus) mergedStatus = o.status || prev.status;
            else mergedStatus = prev.status;
          } else {
            if (!prevStatus || prevStatus === "READY_TO_SHIP") mergedStatus = o.status || prev.status;
          }

          const moneyFromPayments = source === "payments_sales";
          const nextGross = o.grossSales || 0;
          const nextReturn = o.returnSales || 0;

          toUpdate.push({
            id: prev.id,
            patch: {
              sku: prev.sku || o.sku,
              fsn: prev.fsn || o.fsn || null,
              productTitle: prev.productTitle || o.productTitle || null,
              orderDate: prev.orderDate || o.orderDate,
              status: mergedStatus,
              grossSales: nextGross > 0 ? nextGross : prev.grossSales,
              returnSales: Math.abs(nextReturn) > 0 ? nextReturn : prev.returnSales,
              offerAmount: moneyFromPayments ? Math.max(prev.offerAmount, o.offerAmount) : (prev.offerAmount || o.offerAmount),
              sellerOfferShare: moneyFromPayments ? Math.max(prev.sellerOfferShare, o.sellerOfferShare) : (prev.sellerOfferShare || o.sellerOfferShare),
              fulfilmentSource: prev.fulfilmentSource || o.fulfilmentSource,
              state: prev.state || o.state,
              pincode: prev.pincode || o.pincode,
            },
          });
          st.updated++;
        }
      }

      for (let i = 0; i < toInsert.length; i += 50) {
        await db.insert(orders).values(toInsert.slice(i, i + 50)).onConflictDoNothing();
      }
      for (let i = 0; i < toUpdate.length; i += 60) {
        const slice = toUpdate.slice(i, i + 60);
        if (slice.length > 0) {
          await db.batch(
            slice.map((u) => db.update(orders).set(u.patch).where(eq(orders.id, u.id))) as unknown as Parameters<typeof db.batch>[0]
          );
        }
      }
      await ensureSkusInCostSheet(uniqueIncoming.map((o) => o.sku));
      return st;
    };

    const insertUniqueSettlements = async (incoming: NormalizedSettlement[]) => {
      const st = emptyStats();
      if (incoming.length === 0) return st;
      const normalizedAll = incoming
        .map((s) => ({ ...s, orderItemId: normId(s.orderItemId) }))
        .filter((s) => s.orderItemId);
      if (normalizedAll.length === 0) { st.skippedDuplicate = incoming.length; return st; }

      // fetch only candidate rows by orderItemId (indexed) instead of scanning whole account
      const ids = Array.from(new Set(normalizedAll.map((s) => s.orderItemId)));
      const existingRows: any[] = [];
      for (let i = 0; i < ids.length; i += 80) {
        const slice = ids.slice(i, i + 80);
        const rows = await db
          .select({
            id: settlements.id,
            orderItemId: settlements.orderItemId,
            orderId: settlements.orderId,
            settlementDate: settlements.settlementDate,
            settlementValue: settlements.settlementValue,
            saleAmount: settlements.saleAmount,
            refundAmount: settlements.refundAmount,
            totalOfferAmount: settlements.totalOfferAmount,
            myShare: settlements.myShare,
            customerAddons: settlements.customerAddons,
            offerAdjustments: settlements.offerAdjustments,
            marketplaceFee: settlements.marketplaceFee,
            commissionFee: settlements.commissionFee,
            fixedFee: settlements.fixedFee,
            collectionFee: settlements.collectionFee,
            shippingFee: settlements.shippingFee,
            reverseShippingFee: settlements.reverseShippingFee,
            gstOnFees: settlements.gstOnFees,
            tcs: settlements.tcs,
            tds: settlements.tds,
            claimPayment: settlements.claimPayment,
          })
          .from(settlements)
          .where(and(eq(settlements.accountId, accountId), inArray(settlements.orderItemId, slice)));
        existingRows.push(...rows);
      }

      const sigMap = new Map(existingRows.map((r) => [settlementSig(r as any), r as any]));
      const sigSet = new Set(sigMap.keys());
      const toInsert: (typeof settlements.$inferInsert)[] = [];
      const toEnrich: { id: string; patch: Record<string, number> }[] = [];
      for (const s of normalizedAll) {
        const sig = settlementSig(s as any);
        const existing = sigMap.get(sig);
        if (existing) {
          // Same money event: fill explanatory components if the old row has them empty.
          const patch: Record<string, number> = {};
          for (const k of ["saleAmount", "refundAmount", "totalOfferAmount", "myShare", "customerAddons", "offerAdjustments"]) {
            const oldV = Number(existing[k] ?? 0);
            const newV = Number((s as any)[k] ?? 0);
            if (oldV === 0 && newV !== 0) patch[k] = newV;
          }
          if (Object.keys(patch).length > 0 && existing.id) toEnrich.push({ id: existing.id, patch });
          st.skippedDuplicate++;
          continue;
        }
        sigSet.add(sig);
        sigMap.set(sig, s as any);
        toInsert.push({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          orderItemId: s.orderItemId,
          orderId: s.orderId,
          settlementDate: s.settlementDate,
          settlementValue: s.settlementValue,
          saleAmount: s.saleAmount ?? 0,
          refundAmount: s.refundAmount ?? 0,
          totalOfferAmount: s.totalOfferAmount ?? 0,
          myShare: s.myShare ?? 0,
          customerAddons: s.customerAddons ?? 0,
          offerAdjustments: s.offerAdjustments ?? 0,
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
        st.inserted++;
      }
      for (let i = 0; i < toInsert.length; i += 40) {
        await db.insert(settlements).values(toInsert.slice(i, i + 40)).onConflictDoNothing();
      }
      for (let i = 0; i < toEnrich.length; i += 40) {
        const slice = toEnrich.slice(i, i + 40);
        await db.batch(
          slice.map((u) => db.update(settlements).set(u.patch).where(eq(settlements.id, u.id))) as unknown as Parameters<typeof db.batch>[0]
        );
      }
      return st;
    };

    const insertUniqueAdjustments = async (incoming: NormalizedAccountAdjustment[]) => {
      const st = emptyStats();
      if (incoming.length === 0) return st;
      const adjSig = (a: {
        category: string;
        sheetName: string;
        neftId?: string | null;
        paymentDate?: string | null;
        amount: number;
        gstAmount: number;
        totalValue: number;
        referenceId?: string | null;
      }) =>
        [
          a.category,
          a.sheetName,
          a.neftId ?? "",
          a.paymentDate ?? "",
          moneyKey(a.amount),
          moneyKey(a.gstAmount),
          moneyKey(a.totalValue),
          a.referenceId ?? "",
        ].join("|");

      const existingAll = await db
        .select({
          batchId: fkAccountAdjustments.batchId,
          category: fkAccountAdjustments.category,
          sheetName: fkAccountAdjustments.sheetName,
          neftId: fkAccountAdjustments.neftId,
          paymentDate: fkAccountAdjustments.paymentDate,
          amount: fkAccountAdjustments.amount,
          gstAmount: fkAccountAdjustments.gstAmount,
          totalValue: fkAccountAdjustments.totalValue,
          referenceId: fkAccountAdjustments.referenceId,
        })
        .from(fkAccountAdjustments)
        .where(eq(fkAccountAdjustments.accountId, accountId));

      const otherCountMap = new Map<string, number>();
      const selfCountMap = new Map<string, number>();
      for (const r of existingAll) {
        const s = adjSig(r);
        if (r.batchId === batchId) {
          selfCountMap.set(s, (selfCountMap.get(s) ?? 0) + 1);
        } else {
          otherCountMap.set(s, (otherCountMap.get(s) ?? 0) + 1);
        }
      }

      const toInsert: (typeof fkAccountAdjustments.$inferInsert)[] = [];
      for (const a of incoming) {
        const s = adjSig(a);
        const otherCount = otherCountMap.get(s) ?? 0;
        const selfCount = selfCountMap.get(s) ?? 0;
        if (selfCount < otherCount) {
          selfCountMap.set(s, selfCount + 1);
          st.skippedDuplicate++;
          continue;
        }
        selfCountMap.set(s, selfCount + 1);
        toInsert.push({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          category: a.category,
          sheetName: a.sheetName,
          neftId: a.neftId ?? null,
          paymentDate: a.paymentDate ?? null,
          amount: Number(a.amount || 0),
          gstAmount: Number(a.gstAmount || 0),
          totalValue: Number(a.totalValue || 0),
          referenceId: a.referenceId ?? null,
          rowType: a.rowType ?? null,
        });
        st.inserted++;
      }

      for (let i = 0; i < toInsert.length; i += 60) {
        await db.insert(fkAccountAdjustments).values(toInsert.slice(i, i + 60)).onConflictDoNothing();
      }
      return st;
    };

    // create batch on first chunk (unless enriching an existing legacy batch)
    if (isFirstChunk && !isEnrichingLegacyBatch) {
      await db.insert(uploadBatches).values({
        id: batchId,
        accountId,
        uploadType,
        fileName,
        rowCount: totalRows,
        status: "completed",
        errorMessage: null,
        fileHash,
        metaJson,
        uploadedAt: new Date(),
      }).onConflictDoNothing();
    }

    let chunkStats = emptyStats();

    if (uploadType === "orders" && Array.isArray(body.orders)) {
      chunkStats = mergeStats(chunkStats, await upsertOrders(body.orders as NormalizedOrder[], "orders"));
    }

    if (uploadType === "payments") {
      if (Array.isArray(body.salesOrders) && body.salesOrders.length > 0) {
        chunkStats = mergeStats(chunkStats, await upsertOrders(body.salesOrders as NormalizedOrder[], "payments_sales"));
      }
      if (Array.isArray(body.settlements) && body.settlements.length > 0) {
        chunkStats = mergeStats(chunkStats, await insertUniqueSettlements(body.settlements as NormalizedSettlement[]));
      }
      if (Array.isArray(body.accountAdjustments) && body.accountAdjustments.length > 0) {
        chunkStats = mergeStats(chunkStats, await insertUniqueAdjustments(body.accountAdjustments as NormalizedAccountAdjustment[]));
      }
    }

    if (uploadType === "ads" && Array.isArray(body.ads)) {
      const incomingAds = body.ads as NormalizedAd[];
      // scope existing check to this account but only for relevant dates to keep it fast
      const dates = Array.from(new Set(incomingAds.map(a=>a.reportDate).filter(Boolean) as string[]));
      const adSelectCols = {
        batchId: adsReports.batchId,
        reportType: adsReports.reportType,
        campaignName: adsReports.campaignName,
        sku: adsReports.sku,
        reportDate: adsReports.reportDate,
        views: adsReports.views,
        clicks: adsReports.clicks,
        unitsSold: adsReports.unitsSold,
        adSpend: adsReports.adSpend,
        adRevenue: adsReports.adRevenue,
        rawJson: adsReports.rawJson,
      };
      let existingAds: {
        batchId: string;
        reportType: string;
        campaignName: string | null;
        sku: string | null;
        reportDate: string | null;
        views: number;
        clicks: number;
        unitsSold: number;
        adSpend: number;
        adRevenue: number;
        rawJson: string | null;
      }[] = [];
      if (dates.length > 0) {
        for (let i=0;i<dates.length;i+=60) {
          const slice = dates.slice(i,i+60);
          const rows = await db
            .select(adSelectCols)
            .from(adsReports)
            .where(and(eq(adsReports.accountId, accountId), inArray(adsReports.reportDate, slice)));
          existingAds.push(...rows);
        }
      } else {
        existingAds = await db
          .select(adSelectCols)
          .from(adsReports)
          .where(eq(adsReports.accountId, accountId));
      }

      // Count how many times each signature exists in OTHER batches (never block distinct AdGroups inside the same upload!)
      const otherStrictCount = new Map<string, number>();
      const selfStrictCount = new Map<string, number>();
      const otherLegacyNullGroupCount = new Map<string, number>();
      const selfLegacyCount = new Map<string, number>();
      const otherBatchCampaignSpend = new Set<string>();

      for (const e of existingAds) {
        const gk = parseAdGroupKeyFromRaw(e.rawJson);
        const sSig = adSig({ ...e, adGroupKey: gk }, true);
        const lSig = adSig(e, false);
        if (e.batchId === batchId) {
          selfStrictCount.set(sSig, (selfStrictCount.get(sSig) ?? 0) + 1);
          selfLegacyCount.set(lSig, (selfLegacyCount.get(lSig) ?? 0) + 1);
        } else {
          otherStrictCount.set(sSig, (otherStrictCount.get(sSig) ?? 0) + 1);
          if (!gk) {
            otherLegacyNullGroupCount.set(lSig, (otherLegacyNullGroupCount.get(lSig) ?? 0) + 1);
          }
          if (e.sku && e.reportDate && Number(e.adSpend) > 0) {
            otherBatchCampaignSpend.add(
              `${e.campaignName ?? ""}|${normSku(e.sku)}|${e.reportDate}|${moneyKey(e.adSpend)}`
            );
          }
        }
      }

      const list: (typeof adsReports.$inferInsert)[] = [];
      for (const a of incomingAds) {
        const sSig = adSig(a, true);
        const lSig = adSig(a, false);

        const dupStrict = (selfStrictCount.get(sSig) ?? 0) < (otherStrictCount.get(sSig) ?? 0);
        const dupLegacy =
          Boolean(a.adGroupKey) &&
          (selfLegacyCount.get(lSig) ?? 0) < (otherLegacyNullGroupCount.get(lSig) ?? 0);

        if (dupStrict || dupLegacy) {
          selfStrictCount.set(sSig, (selfStrictCount.get(sSig) ?? 0) + 1);
          selfLegacyCount.set(lSig, (selfLegacyCount.get(lSig) ?? 0) + 1);
          chunkStats.skippedDuplicate++;
          continue;
        }

        // Only warn if another uploaded file already has >₹0 spend on the exact same campaign + SKU + date + spend
        const overlapKey =
          a.sku && a.reportDate && Number(a.adSpend) > 0
            ? `${a.campaignName ?? ""}|${normSku(a.sku)}|${a.reportDate}|${moneyKey(a.adSpend)}`
            : null;
        if (overlapKey && otherBatchCampaignSpend.has(overlapKey)) {
          if (chunkStats.warnings.length < 20) {
            chunkStats.warnings.push(
              `Possible overlapping ad row kept for ${a.sku} (${a.campaignName || "Campaign"} • ${a.reportDate}) seen in another batch.`
            );
          }
        }

        selfStrictCount.set(sSig, (selfStrictCount.get(sSig) ?? 0) + 1);
        selfLegacyCount.set(lSig, (selfLegacyCount.get(lSig) ?? 0) + 1);

        list.push({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          reportType: a.reportType,
          campaignName: a.campaignName,
          sku: a.sku ? String(a.sku).trim() : null,
          reportDate: a.reportDate,
          views: a.views,
          clicks: a.clicks,
          unitsSold: a.unitsSold,
          adSpend: a.adSpend,
          adRevenue: a.adRevenue,
          adGstCredit: a.adGstCredit,
          rawJson: a.adGroupKey ? JSON.stringify({ adGroupKey: a.adGroupKey }) : null,
        });
        chunkStats.inserted++;
      }
      for (let i = 0; i < list.length; i += 50) {
        await db.insert(adsReports).values(list.slice(i, i + 50)).onConflictDoNothing();
      }
      await ensureSkusInCostSheet(incomingAds.map(a => a.sku || "").filter(Boolean) as string[]);
    }

    if (uploadType === "ad_orders" && Array.isArray(body.adOrders)) {
      const incoming = (body.adOrders as NormalizedAdOrder[])
        .map((r) => ({ ...r, orderId: normId(r.orderId || r.orderItemId || "") }))
        .filter((r) => r.orderId);
      const orderIds = Array.from(new Set(incoming.map((r) => r.orderId)));
      const existingRows: {
        orderId: string;
        orderItemId: string | null;
        campaignName: string | null;
        sku: string | null;
        fsn: string | null;
        orderDate: string | null;
      }[] = [];
      for (let i = 0; i < orderIds.length; i += 80) {
        const slice = orderIds.slice(i, i + 80);
        const rows = await db
          .select({
            orderId: fkAdOrders.orderId,
            orderItemId: fkAdOrders.orderItemId,
            campaignName: fkAdOrders.campaignName,
            sku: fkAdOrders.sku,
            fsn: fkAdOrders.fsn,
            orderDate: fkAdOrders.orderDate,
          })
          .from(fkAdOrders)
          .where(and(eq(fkAdOrders.accountId, accountId), inArray(fkAdOrders.orderId, slice)));
        existingRows.push(...rows);
      }
      const existingSigs = new Set(existingRows.map((r) => adOrderSig(r)));
      const toInsert: (typeof fkAdOrders.$inferInsert)[] = [];
      for (const r of incoming) {
        const sig = adOrderSig(r);
        if (existingSigs.has(sig)) {
          chunkStats.skippedDuplicate++;
          continue;
        }
        existingSigs.add(sig);
        toInsert.push({
          id: crypto.randomUUID(),
          accountId,
          batchId,
          orderId: r.orderId,
          orderItemId: r.orderItemId ? normId(r.orderItemId) : null,
          campaignId: r.campaignId ?? null,
          campaignName: r.campaignName ?? null,
          adGroupName: r.adGroupName ?? null,
          sku: r.sku ? String(r.sku).trim() : null,
          fsn: r.fsn ? String(r.fsn).trim().toUpperCase() : null,
          orderDate: r.orderDate ?? null,
          attributionType: r.attributionType ?? "Paid",
          unitsSold: Math.max(0, Math.round(Number(r.unitsSold || 1))),
          adRevenue: Number(r.adRevenue || 0),
          adSpend: Number(r.adSpend || 0),
        });
        chunkStats.inserted++;
      }
      for (let i = 0; i < toInsert.length; i += 50) {
        await db.insert(fkAdOrders).values(toInsert.slice(i, i + 50)).onConflictDoNothing();
      }
      await ensureSkusInCostSheet(incoming.map((a) => a.sku || "").filter(Boolean) as string[]);
    }

    if (uploadType === "cost_sheet" && Array.isArray(body.costs)) {
      const now = new Date();
      const incoming = body.costs as NormalizedCost[];
      const existingRows = await db
        .select({ id: skuCosts.id, sku: skuCosts.sku, validFrom: skuCosts.validFrom, validTo: skuCosts.validTo })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId));
      const costKey = (sku: string, vf?: string | null, vt?: string | null) => `${normSku(sku)}|${vf ?? ""}|${vt ?? ""}`;
      const existingMap = new Map(existingRows.map((r) => [costKey(r.sku, r.validFrom, r.validTo), r.id]));

      const toInsert: (typeof skuCosts.$inferInsert)[] = [];
      const toUpdate: { id: string; data: NormalizedCost }[] = [];
      for (const c of incoming) {
        const k = costKey(c.sku, c.validFrom, c.validTo);
        const existingId = existingMap.get(k);
        if (existingId) { toUpdate.push({ id: existingId, data: c }); chunkStats.updated++; }
        else {
          toInsert.push({ id: crypto.randomUUID(), accountId, ...c, updatedAt: now });
          existingMap.set(k, "pending");
          chunkStats.inserted++;
        }
      }
      for (let i = 0; i < toInsert.length; i += 80) {
        await db.insert(skuCosts).values(toInsert.slice(i, i + 80)).onConflictDoNothing();
      }
      for (let i = 0; i < toUpdate.length; i += 100) {
        const slice = toUpdate.slice(i, i + 100);
        if (slice.length > 0) {
          await db.batch(
            slice.map((u) => db.update(skuCosts).set({ ...u.data, updatedAt: now }).where(eq(skuCosts.id, u.id))) as unknown as Parameters<typeof db.batch>[0]
          );
        }
      }
    }

    // persist rolling stats on batch
    if (fileHash || metaJson || chunkStats.inserted || chunkStats.updated || chunkStats.skippedDuplicate) {
      try {
        const prev = await db.select({ metaJson: uploadBatches.metaJson }).from(uploadBatches).where(eq(uploadBatches.id, batchId));
        const prevMeta = prev[0]?.metaJson ? JSON.parse(prev[0].metaJson) : {};
        const prevStats = (prevMeta.importStats as ImportStats | undefined) ?? emptyStats();
        const merged = mergeStats(prevStats, chunkStats);
        const nextMeta = { ...prevMeta, ...(metaJson ? { fileMeta: JSON.parse(metaJson) } : {}), importStats: merged, fileHash };
        await db.update(uploadBatches).set({ metaJson: JSON.stringify(nextMeta), fileHash: fileHash ?? undefined }).where(eq(uploadBatches.id, batchId));
      } catch {
        // non-fatal; import already succeeded
      }
    }

    invalidateAccountRawCache(accountId);
    return NextResponse.json({ ok: true, batchId, resolvedBatchId: batchId, stats: chunkStats, duplicate: false, enrichedLegacy: isEnrichingLegacyBatch });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ingest failed" },
      { status: 500 }
    );
  }
}