import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzAccounts,
  amzUploadBatches,
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzSkuCosts,
  amzInventoryLedger,
} from "@/db/schema";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

async function runBatchStatements<T>(db: ReturnType<typeof getDb>, statements: T[], size = 80) {
  for (let i = 0; i < statements.length; i += size) {
    const slice = statements.slice(i, i + size);
    if (slice.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await db.batch(slice as [any, ...any[]]);
    }
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const uploadType = String(body.uploadType ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const fileHash = body.fileHash ? String(body.fileHash).trim() : null;
    const isFinalChunk = body.isFinalChunk !== false;
    const chunkIndex = typeof body.chunkIndex === "number" ? body.chunkIndex : 0;
    const forceReplace = Boolean(body.forceReplace);

    if (!uploadType) {
      return NextResponse.json({ error: "Missing uploadType" }, { status: 400 });
    }

    const auth = await resolveAuthorizedAmzAccount(req, body.accountId ? String(body.accountId) : null);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const accountId = auth.accountId;

    const db = getDb();
    const now = new Date();

    if (fileHash && chunkIndex === 0 && !forceReplace) {
      const existingBatch = await db
        .select({ id: amzUploadBatches.id })
        .from(amzUploadBatches)
        .where(
          and(
            eq(amzUploadBatches.accountId, accountId),
            eq(amzUploadBatches.fileHash, fileHash),
            eq(amzUploadBatches.status, "processed")
          )
        );
      if (existingBatch.length > 0) {
        return NextResponse.json({ ok: true, duplicate: true, inserted: 0, updated: 0 });
      }
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    if (uploadType === "settlement" && Array.isArray(body.settlementLines)) {
      const incoming = body.settlementLines as Record<string, unknown>[];
      const replaceIds: string[] = Array.isArray(body.replaceSettlementIds)
        ? body.replaceSettlementIds.map((s: unknown) => String(s ?? "").trim()).filter((s: string) => s && s !== "UNKNOWN")
        : chunkIndex === 0 && isFinalChunk
          ? Array.from(new Set(incoming.map((l) => String(l.settlementId ?? "").trim()).filter((s) => s && s !== "UNKNOWN")))
          : [];

      if (replaceIds.length > 0) {
        for (let i = 0; i < replaceIds.length; i += 100) {
          await db
            .delete(amzSettlementLines)
            .where(and(eq(amzSettlementLines.accountId, accountId), inArray(amzSettlementLines.settlementId, replaceIds.slice(i, i + 100))));
        }
      }

      const rows = incoming.map((l) => ({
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
      const incoming = body.orders as Record<string, unknown>[];
      const orderIds = Array.from(new Set(incoming.map((o) => String(o.orderId ?? "").trim()).filter(Boolean)));
      const existingMap = new Map<string, string>();
      for (let i = 0; i < orderIds.length; i += 200) {
        const slice = orderIds.slice(i, i + 200);
        const existing = await db
          .select({ id: amzOrders.id, orderId: amzOrders.orderId, sku: amzOrders.sku })
          .from(amzOrders)
          .where(and(eq(amzOrders.accountId, accountId), inArray(amzOrders.orderId, slice)));
        for (const e of existing) {
          existingMap.set(`${e.orderId}|${e.sku.toLowerCase()}`, e.id);
        }
      }

      const toInsert: (typeof amzOrders.$inferInsert)[] = [];
      const updateOps = [];
      for (const o of incoming) {
        const orderId = String(o.orderId ?? "").trim();
        const sku = String(o.sku ?? "").trim();
        if (!orderId || !sku) continue;
        const k = `${orderId}|${sku.toLowerCase()}`;
        const payload = {
          accountId,
          orderId,
          sku,
          asin: o.asin ? String(o.asin) : null,
          orderDate: o.orderDate ? String(o.orderDate) : null,
          status: String(o.status ?? "Shipped"),
          fulfilmentChannel: String(o.fulfilmentChannel ?? "FBA"),
          quantity: Number(o.quantity ?? 1),
          itemPrice: Number(o.itemPrice ?? 0),
          state: o.state ? String(o.state) : null,
          city: o.city ? String(o.city) : null,
        };
        const existingId = existingMap.get(k);
        if (existingId && existingId !== "pending") {
          updateOps.push(db.update(amzOrders).set(payload).where(eq(amzOrders.id, existingId)));
          updated++;
        } else if (!existingId) {
          existingMap.set(k, "pending");
          toInsert.push({ id: crypto.randomUUID(), ...payload });
        }
      }
      await runBatchStatements(db, updateOps);
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(amzOrders).values(toInsert.slice(i, i + 200));
      }
      inserted = toInsert.length;
    } else if (uploadType === "returns" && Array.isArray(body.returns)) {
      const incoming = body.returns as Record<string, unknown>[];
      const orderIds = Array.from(new Set(incoming.map((r) => String(r.orderId ?? "").trim()).filter(Boolean)));
      const existingSet = new Set<string>();
      for (let i = 0; i < orderIds.length; i += 200) {
        const slice = orderIds.slice(i, i + 200);
        const existing = await db
          .select({ orderId: amzReturns.orderId, sku: amzReturns.sku, returnDate: amzReturns.returnDate })
          .from(amzReturns)
          .where(and(eq(amzReturns.accountId, accountId), inArray(amzReturns.orderId, slice)));
        for (const e of existing) {
          existingSet.add(`${e.orderId}|${e.sku.toLowerCase()}|${e.returnDate ?? ""}`);
        }
      }

      const toInsert: (typeof amzReturns.$inferInsert)[] = [];
      for (const r of incoming) {
        const orderId = String(r.orderId ?? "").trim();
        const sku = String(r.sku ?? "").trim();
        const returnDate = r.returnDate ? String(r.returnDate) : null;
        if (!orderId || !sku) continue;
        const k = `${orderId}|${sku.toLowerCase()}|${returnDate ?? ""}`;
        if (existingSet.has(k)) {
          skipped++;
          continue;
        }
        existingSet.add(k);
        toInsert.push({
          id: crypto.randomUUID(),
          accountId,
          orderId,
          sku,
          returnDate,
          quantity: Number(r.quantity ?? 1),
          reason: r.reason ? String(r.reason) : null,
          status: r.status ? String(r.status) : null,
        });
      }
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(amzReturns).values(toInsert.slice(i, i + 200));
      }
      inserted = toInsert.length;
    } else if (uploadType === "ads" && Array.isArray(body.ads)) {
      const incoming = body.ads as Record<string, unknown>[];
      const existingRows = await db.select().from(amzAds).where(eq(amzAds.accountId, accountId));
      const existingMap = new Map<string, string>();
      for (const e of existingRows) {
        existingMap.set(`${e.reportDate ?? ""}|${(e.campaignName ?? "").toLowerCase()}|${(e.sku ?? "").toLowerCase()}`, e.id);
      }

      const toInsert: (typeof amzAds.$inferInsert)[] = [];
      const updateOps = [];
      for (const a of incoming) {
        const reportDate = a.reportDate ? String(a.reportDate) : null;
        const campaignName = a.campaignName ? String(a.campaignName) : null;
        const sku = a.sku ? String(a.sku) : null;
        const k = `${reportDate ?? ""}|${(campaignName ?? "").toLowerCase()}|${(sku ?? "").toLowerCase()}`;
        const payload = {
          accountId,
          reportDate,
          campaignName,
          sku,
          impressions: Number(a.impressions ?? 0),
          clicks: Number(a.clicks ?? 0),
          orders: Number(a.orders ?? 0),
          adSpend: Number(a.adSpend ?? 0),
          adSales: Number(a.adSales ?? 0),
        };
        const existingId = existingMap.get(k);
        if (existingId && existingId !== "pending") {
          updateOps.push(db.update(amzAds).set(payload).where(eq(amzAds.id, existingId)));
          updated++;
        } else if (!existingId) {
          existingMap.set(k, "pending");
          toInsert.push({ id: crypto.randomUUID(), ...payload });
        }
      }
      await runBatchStatements(db, updateOps);
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(amzAds).values(toInsert.slice(i, i + 200));
      }
      inserted = toInsert.length;
    } else if ((uploadType === "inventory" || uploadType === "business") && Array.isArray(body.ledger)) {
      const existingRows = await db
        .select()
        .from(amzInventoryLedger)
        .where(eq(amzInventoryLedger.accountId, accountId));
      const existingMap = new Map(existingRows.map((e) => [e.sku.toLowerCase().trim(), e]));
      const toInsert: (typeof amzInventoryLedger.$inferInsert)[] = [];
      const updateOps = [];

      for (const l of body.ledger as Record<string, unknown>[]) {
        const sku = String(l.sku ?? "").trim();
        if (!sku) continue;
        const k = sku.toLowerCase();
        const prev = existingMap.get(k);

        if (prev) {
          const patch: Partial<typeof amzInventoryLedger.$inferInsert> = {
            asin: l.asin ? String(l.asin) : prev.asin,
            fnsku: l.fnsku ? String(l.fnsku) : prev.fnsku,
            updatedAt: now,
          };
          if (uploadType === "inventory") {
            patch.availableQty = Number(l.availableQty ?? prev.availableQty);
            patch.fcTransferQty = Number(l.fcTransferQty ?? prev.fcTransferQty);
            patch.fcProcessingQty = Number(l.fcProcessingQty ?? prev.fcProcessingQty);
            patch.customerDamagedQty = Number(l.customerDamagedQty ?? prev.customerDamagedQty);
            patch.warehouseDamagedQty = Number(l.warehouseDamagedQty ?? prev.warehouseDamagedQty);
            patch.unfulfillableQty = Number(l.unfulfillableQty ?? prev.unfulfillableQty);
            if (Number(l.storageFeeEst ?? 0) > 0) patch.storageFeeEst = Number(l.storageFeeEst);
            if (Number(l.reimbursedQty ?? 0) > 0) patch.reimbursedQty = Number(l.reimbursedQty);
            if (Number(l.reimbursedAmount ?? 0) > 0) patch.reimbursedAmount = Number(l.reimbursedAmount);
          } else {
            patch.sessions = Number(l.sessions ?? prev.sessions);
            patch.buyBoxPct = Number(l.buyBoxPct ?? prev.buyBoxPct);
            patch.unitSessionPct = Number(l.unitSessionPct ?? prev.unitSessionPct);
          }
          updateOps.push(db.update(amzInventoryLedger).set(patch).where(eq(amzInventoryLedger.id, prev.id)));
          updated++;
        } else {
          const row: typeof amzInventoryLedger.$inferSelect = {
            id: crypto.randomUUID(),
            accountId,
            sku,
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
          };
          existingMap.set(k, row);
          toInsert.push(row);
        }
      }
      await runBatchStatements(db, updateOps);
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(amzInventoryLedger).values(toInsert.slice(i, i + 200));
      }
      inserted = toInsert.length;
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
        rowCount: Number(body.totalRows ?? inserted + updated),
        status: "processed",
        metaJson: JSON.stringify({
          ...(typeof body.meta === "object" && body.meta ? body.meta : {}),
          source: auth.isExtension ? "chrome_extension" : "portal_upload",
          inserted,
          updated,
          skipped,
        }),
        uploadedAt: now,
      });

      await db
        .update(amzAccounts)
        .set({ lastSyncedAt: now })
        .where(eq(amzAccounts.id, accountId));
    }

    return NextResponse.json({ ok: true, inserted, updated, skipped });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
