import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders, skuCosts } from "@/db/schema";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    if (!accountId) {
      return NextResponse.json(
        { error: "accountId is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [orderSkus, existingCosts] = await Promise.all([
      db
        .selectDistinct({ sku: orders.sku })
        .from(orders)
        .where(eq(orders.accountId, accountId)),
      db
        .select({ sku: skuCosts.sku })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId)),
    ]);

    const existingSet = new Set(existingCosts.map((c) => c.sku));
    const missing = orderSkus
      .map((o) => o.sku)
      .filter((s) => s && !existingSet.has(s));

    if (missing.length > 0) {
      const now = new Date();
      const toInsert = missing.map((sku) => ({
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
        actualWeightGrams: 500,
        validFrom: null,
        validTo: null,
        updatedAt: now,
      }));
      // Insert in chunks of 200 for SQLite parameter limits
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(skuCosts).values(toInsert.slice(i, i + 200));
      }
    }

    invalidateAccountRawCache(accountId);
    return NextResponse.json({
      ok: true,
      added: missing.length,
      totalOrderSkus: orderSkus.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync SKUs" },
      { status: 500 }
    );
  }
}
