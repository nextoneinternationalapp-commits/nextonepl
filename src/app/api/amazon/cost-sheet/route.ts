import { NextResponse } from "next/server";
import { eq, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { amzSkuCosts } from "@/db/schema";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) return NextResponse.json({ items: [] });
    const db = getDb();
    const items = await db
      .select()
      .from(amzSkuCosts)
      .where(eq(amzSkuCosts.accountId, accountId))
      .orderBy(asc(amzSkuCosts.sku));
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const items = Array.isArray(body.items) ? body.items : [];
    if (!accountId || items.length === 0) {
      return NextResponse.json({ error: "Missing accountId or items" }, { status: 400 });
    }
    const db = getDb();
    const now = new Date();
    const existing = await db.select().from(amzSkuCosts).where(eq(amzSkuCosts.accountId, accountId));
    const key = (s: string, vf?: string | null, vt?: string | null) => `${s.toLowerCase()}|${vf ?? ""}|${vt ?? ""}`;
    const map = new Map(existing.map((e) => [key(e.sku, e.validFrom, e.validTo), e.id]));

    for (const raw of items as Record<string, unknown>[]) {
      const sku = String(raw.sku ?? "").trim();
      if (!sku) continue;
      const vf = raw.validFrom ? String(raw.validFrom) : null;
      const vt = raw.validTo ? String(raw.validTo) : null;
      const payload = {
        accountId,
        sku,
        asin: raw.asin ? String(raw.asin) : null,
        productName: raw.productName ? String(raw.productName) : null,
        fulfilmentType: String(raw.fulfilmentType ?? "FBA"),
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
        validFrom: vf,
        validTo: vt,
        updatedAt: now,
      };
      const existingId = map.get(key(sku, vf, vt));
      if (existingId) {
        await db.update(amzSkuCosts).set(payload).where(eq(amzSkuCosts.id, existingId));
      } else {
        await db.insert(amzSkuCosts).values({ id: crypto.randomUUID(), ...payload });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
