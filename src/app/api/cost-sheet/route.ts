import { NextResponse } from "next/server";
import { eq, and, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { skuCosts } from "@/db/schema";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ items: [] });
    }

    const db = getDb();
    const rawItems = await db
      .select()
      .from(skuCosts)
      .where(eq(skuCosts.accountId, accountId))
      .orderBy(asc(skuCosts.sku));

    // Deduplicate by sku (keep highest productCost or latest) so UI never gets duplicate keys
    const deduped = new Map<string, (typeof rawItems)[number]>();
    for (const row of rawItems) {
      const existing = deduped.get(row.sku);
      if (!existing || row.productCost > existing.productCost) {
        deduped.set(row.sku, row);
      }
    }

    return NextResponse.json({
      items: Array.from(deduped.values()),
      historyItems: rawItems,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load cost sheet" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!accountId || items.length === 0) {
      return NextResponse.json(
        { error: "accountId and items[] are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const now = new Date();

    const existingRows = await db
      .select({ id: skuCosts.id, sku: skuCosts.sku, validFrom: skuCosts.validFrom, validTo: skuCosts.validTo })
      .from(skuCosts)
      .where(eq(skuCosts.accountId, accountId));
    const existingMap = new Map(
      existingRows.map((r) => [`${r.sku.toLowerCase()}|${r.validFrom ?? ""}|${r.validTo ?? ""}`, r.id])
    );

    const toInsert: (typeof skuCosts.$inferInsert)[] = [];
    const toUpdate: { id: string; payload: Omit<typeof skuCosts.$inferInsert, "id"> }[] = [];

    for (const raw of items) {
      const sku = String(raw.sku ?? "").trim();
      if (!sku) continue;

      const payload = {
        accountId,
        sku,
        productName: raw.productName ? String(raw.productName) : null,
        productCost: Number(raw.productCost ?? 0),
        packagingCost: Number(raw.packagingCost ?? 0),
        freightIn: Number(raw.freightIn ?? 0),
        labourCost: Number(raw.labourCost ?? 0),
        otherCost: Number(raw.otherCost ?? 0),
        sellingGstPct: Number(raw.sellingGstPct ?? 18),
        purchaseGstPct: Number(raw.purchaseGstPct ?? 18),
        packagingGstPct: Number(raw.packagingGstPct ?? 18),
        isCostWithGst: Boolean(raw.isCostWithGst ?? false),
        returnLossPct: Number(raw.returnLossPct ?? 0),
        rtoPackagingLoss: Number(raw.rtoPackagingLoss ?? 0),
        actualWeightGrams:
          raw.actualWeightGrams !== undefined && raw.actualWeightGrams !== null
            ? Number(raw.actualWeightGrams)
            : null,
        validFrom: raw.validFrom ? String(raw.validFrom) : null,
        validTo: raw.validTo ? String(raw.validTo) : null,
        updatedAt: now,
      };

      const key = `${sku.toLowerCase()}|${payload.validFrom ?? ""}|${payload.validTo ?? ""}`;
      const existingId = existingMap.get(key);
      if (existingId) {
        toUpdate.push({ id: existingId, payload });
      } else {
        toInsert.push({ id: crypto.randomUUID(), ...payload });
        existingMap.set(key, "pending");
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
            db.update(skuCosts).set(u.payload).where(eq(skuCosts.id, u.id))
          ) as unknown as Parameters<typeof db.batch>[0]
        );
      }
    }

    invalidateAccountRawCache(accountId);
    return NextResponse.json({ ok: true, count: items.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save cost sheet" },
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
      await db.delete(skuCosts).where(eq(skuCosts.accountId, accountId));
      invalidateAccountRawCache(accountId);
      return NextResponse.json({ ok: true, reset: true });
    }

    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    await db.delete(skuCosts).where(eq(skuCosts.id, id));
    invalidateAccountRawCache(accountId ?? undefined);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete SKU" },
      { status: 500 }
    );
  }
}
