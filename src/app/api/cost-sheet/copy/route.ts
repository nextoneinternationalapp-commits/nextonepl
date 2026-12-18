import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { skuCosts } from "@/db/schema";
import { normalizeSiblingBase } from "@/lib/cost-shortcuts";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const targetAccountId = String(body.targetAccountId ?? "").trim();
    const sourceAccountId = String(body.sourceAccountId ?? "").trim();
    const overwriteExisting = Boolean(body.overwriteExisting ?? false);

    if (!targetAccountId || !sourceAccountId || targetAccountId === sourceAccountId) {
      return NextResponse.json(
        { error: "Valid distinct sourceAccountId and targetAccountId are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [sourceRows, targetRows] = await Promise.all([
      db.select().from(skuCosts).where(eq(skuCosts.accountId, sourceAccountId)),
      db.select().from(skuCosts).where(eq(skuCosts.accountId, targetAccountId)),
    ]);

    const exactMap = new Map<string, (typeof sourceRows)[number]>();
    const siblingMap = new Map<string, (typeof sourceRows)[number]>();
    for (const s of sourceRows) {
      if (s.productCost <= 0) continue;
      exactMap.set(s.sku.toLowerCase(), s);
      const base = normalizeSiblingBase(s.sku);
      if (!siblingMap.has(base)) siblingMap.set(base, s);
    }

    const now = new Date();
    const updates: { id: string; src: (typeof sourceRows)[number] }[] = [];

    for (const t of targetRows) {
      if (!overwriteExisting && t.productCost > 0) continue;
      const match =
        exactMap.get(t.sku.toLowerCase()) ??
        siblingMap.get(normalizeSiblingBase(t.sku));
      if (!match) continue;
      updates.push({ id: t.id, src: match });
    }

    for (let i = 0; i < updates.length; i += 100) {
      const slice = updates.slice(i, i + 100);
      if (slice.length > 0) {
        await db.batch(
          slice.map((u) =>
            db
              .update(skuCosts)
              .set({
                productName: u.src.productName,
                productCost: u.src.productCost,
                packagingCost: u.src.packagingCost,
                sellingGstPct: u.src.sellingGstPct,
                purchaseGstPct: u.src.purchaseGstPct,
                packagingGstPct: u.src.packagingGstPct,
                isCostWithGst: u.src.isCostWithGst,
                actualWeightGrams: u.src.actualWeightGrams,
                updatedAt: now,
              })
              .where(eq(skuCosts.id, u.id))
          ) as unknown as Parameters<typeof db.batch>[0]
        );
      }
    }

    invalidateAccountRawCache(targetAccountId);
    return NextResponse.json({ ok: true, updatedCount: updates.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to copy costs" },
      { status: 500 }
    );
  }
}
