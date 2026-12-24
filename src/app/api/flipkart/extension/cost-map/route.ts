import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { skuAliases, skuCosts } from "@/db/schema";
import { resolveAuthorizedFkAccount, sha256Hex } from "@/lib/flipkart/ext-auth";

function norm(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^SKU:\s*/i, "")
    .trim()
    .toLowerCase();
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: searchParams.get("accountId"),
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const { accountId, hideCostSheet } = auth.ctx;

    if (hideCostSheet) {
      return NextResponse.json({
        ok: true,
        hideCostSheet: true,
        costs: {},
        aliases: {},
        count: 0,
      });
    }

    const [costRows, aliasRows] = await Promise.all([
      db
        .select({
          sku: skuCosts.sku,
          productName: skuCosts.productName,
          productCost: skuCosts.productCost,
          packagingCost: skuCosts.packagingCost,
          freightIn: skuCosts.freightIn,
          labourCost: skuCosts.labourCost,
          otherCost: skuCosts.otherCost,
          sellingGstPct: skuCosts.sellingGstPct,
          purchaseGstPct: skuCosts.purchaseGstPct,
          packagingGstPct: skuCosts.packagingGstPct,
          isCostWithGst: skuCosts.isCostWithGst,
          returnLossPct: skuCosts.returnLossPct,
          rtoPackagingLoss: skuCosts.rtoPackagingLoss,
          validFrom: skuCosts.validFrom,
          validTo: skuCosts.validTo,
        })
        .from(skuCosts)
        .where(eq(skuCosts.accountId, accountId)),
      db
        .select({
          aliasSku: skuAliases.aliasSku,
          canonicalSku: skuAliases.canonicalSku,
        })
        .from(skuAliases)
        .where(eq(skuAliases.accountId, accountId)),
    ]);

    // Prefer latest validFrom row per SKU for fast live extension math
    const sorted = [...costRows].sort((a, b) =>
      String(b.validFrom || "").localeCompare(String(a.validFrom || ""))
    );

    const costs: Record<
      string,
      {
        sku: string;
        name: string;
        baseUnit: number;
        landedUnit: number;
        returnUnitLoss: number;
        sellingGstPct: number;
        returnLossPct: number;
        hasCost: boolean;
      }
    > = {};

    for (const r of sorted) {
      const k = norm(r.sku);
      if (!k || costs[k]) continue;
      const rawProd = Number(r.productCost || 0);
      const baseUnit =
        r.isCostWithGst && r.purchaseGstPct > 0
          ? rawProd / (1 + r.purchaseGstPct / 100)
          : rawProd;
      const extra = Number(r.freightIn || 0) + Number(r.labourCost || 0) + Number(r.otherCost || 0);
      const pkg = Number(r.packagingCost || 0);
      const retPct = Number(r.returnLossPct || 0);
      const rtoPkg = Number(r.rtoPackagingLoss || 0);
      const landedUnit = Number((baseUnit + pkg + extra).toFixed(2));
      const returnUnitLoss = Number(
        (baseUnit * (retPct / 100) + extra * (retPct / 100) + rtoPkg).toFixed(2)
      );

      costs[k] = {
        sku: r.sku,
        name: r.productName || "",
        baseUnit: Number(baseUnit.toFixed(2)),
        landedUnit,
        returnUnitLoss,
        sellingGstPct: Number(r.sellingGstPct ?? 18),
        returnLossPct: retPct,
        hasCost: rawProd > 0,
      };
    }

    const aliases: Record<string, string> = {};
    for (const a of aliasRows) {
      aliases[norm(a.aliasSku)] = norm(a.canonicalSku);
    }

    const payload = {
      ok: true,
      hideCostSheet: false,
      count: Object.keys(costs).length,
      costedCount: Object.values(costs).filter((c) => c.hasCost).length,
      costs,
      aliases,
    };

    const etag = `"${(await sha256Hex(JSON.stringify(payload))).slice(0, 20)}"`;
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: { ETag: etag } });
    }

    return NextResponse.json(payload, { headers: { ETag: etag } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load cost map" },
      { status: 500 }
    );
  }
}
