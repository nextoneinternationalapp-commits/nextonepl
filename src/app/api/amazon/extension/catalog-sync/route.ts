import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzAccounts,
  amzInventoryLedger,
  amzSkuCosts,
  amzUploadBatches,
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
    const items = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
    const isFinalChunk = body.isFinalChunk !== false;

    const auth = await resolveAuthorizedAmzAccount(req, body.accountId ? String(body.accountId) : null);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const accountId = auth.accountId;

    const db = getDb();
    const now = new Date();

    const [existingCosts, existingLedger] = await Promise.all([
      db.select().from(amzSkuCosts).where(eq(amzSkuCosts.accountId, accountId)),
      db.select().from(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, accountId)),
    ]);

    const costBySku = new Map(existingCosts.map((c) => [c.sku.toLowerCase().trim(), c]));
    const ledgerBySku = new Map(existingLedger.map((l) => [l.sku.toLowerCase().trim(), l]));

    const newCosts: (typeof amzSkuCosts.$inferInsert)[] = [];
    const newLedger: (typeof amzInventoryLedger.$inferInsert)[] = [];
    const updateOps = [];
    let seededCosts = 0;
    let updatedLedger = 0;
    let insertedLedger = 0;

    for (const raw of items) {
      const sku = String(raw.sku ?? "").trim();
      if (!sku) continue;
      const k = sku.toLowerCase();
      const asin = raw.asin ? String(raw.asin).trim() : null;
      const fnsku = raw.fnsku ? String(raw.fnsku).trim() : null;
      const productName = raw.productName ? String(raw.productName).trim() : null;
      const fulfilmentType = String(raw.fulfilmentType ?? "FBA").trim() || "FBA";
      const availableQty = Number(raw.availableQty ?? 0);

      const prevCost = costBySku.get(k);
      if (!prevCost) {
        const row: typeof amzSkuCosts.$inferSelect = {
          id: crypto.randomUUID(),
          accountId,
          sku,
          asin,
          productName,
          fulfilmentType,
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
          validFrom: null,
          validTo: null,
          updatedAt: now,
        };
        costBySku.set(k, row);
        newCosts.push(row);
        seededCosts++;
      } else if ((!prevCost.asin && asin) || (!prevCost.productName && productName)) {
        updateOps.push(
          db
            .update(amzSkuCosts)
            .set({
              asin: prevCost.asin ?? asin,
              productName: prevCost.productName ?? productName,
              fulfilmentType: prevCost.fulfilmentType || fulfilmentType,
              updatedAt: now,
            })
            .where(eq(amzSkuCosts.id, prevCost.id))
        );
      }

      const prevLed = ledgerBySku.get(k);
      if (prevLed) {
        updateOps.push(
          db
            .update(amzInventoryLedger)
            .set({
              asin: asin ?? prevLed.asin,
              fnsku: fnsku ?? prevLed.fnsku,
              availableQty: Number.isFinite(availableQty) ? availableQty : prevLed.availableQty,
              updatedAt: now,
            })
            .where(eq(amzInventoryLedger.id, prevLed.id))
        );
        updatedLedger++;
      } else {
        const lRow: typeof amzInventoryLedger.$inferSelect = {
          id: crypto.randomUUID(),
          accountId,
          sku,
          asin,
          fnsku,
          availableQty: Number.isFinite(availableQty) ? availableQty : 0,
          fcTransferQty: 0,
          fcProcessingQty: 0,
          customerDamagedQty: 0,
          warehouseDamagedQty: 0,
          unfulfillableQty: 0,
          storageFeeEst: 0,
          reimbursedQty: 0,
          reimbursedAmount: 0,
          sessions: 0,
          buyBoxPct: 0,
          unitSessionPct: 0,
          updatedAt: now,
        };
        ledgerBySku.set(k, lRow);
        newLedger.push(lRow);
        insertedLedger++;
      }
    }

    await runBatchStatements(db, updateOps);
    for (let i = 0; i < newCosts.length; i += 200) {
      await db.insert(amzSkuCosts).values(newCosts.slice(i, i + 200));
    }
    for (let i = 0; i < newLedger.length; i += 200) {
      await db.insert(amzInventoryLedger).values(newLedger.slice(i, i + 200));
    }

    if (isFinalChunk) {
      await db.insert(amzUploadBatches).values({
        id: crypto.randomUUID(),
        accountId,
        uploadType: "catalog_sync",
        fileName: "SellerCentral_ManageInventory_Live",
        fileHash: null,
        rowCount: Number(body.totalRows ?? items.length),
        status: "processed",
        metaJson: JSON.stringify({
          source: "chrome_extension",
          seededCosts,
          insertedLedger,
          updatedLedger,
        }),
        uploadedAt: now,
      });

      await db.update(amzAccounts).set({ lastSyncedAt: now }).where(eq(amzAccounts.id, accountId));
    }

    return NextResponse.json({
      ok: true,
      seededCosts,
      insertedLedger,
      updatedLedger,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Catalog sync failed" },
      { status: 500 }
    );
  }
}
