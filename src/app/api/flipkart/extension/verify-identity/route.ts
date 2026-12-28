import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkExtBindings, orders, skuCosts } from "@/db/schema";
import { resolveAuthorizedFkAccount } from "@/lib/flipkart/ext-auth";

function norm(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^SKU:\s*/i, "")
    .trim()
    .toLowerCase();
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      accountId?: string;
      sellerId?: string | null;
      sellerName?: string | null;
      gstin?: string | null;
      sampleSkus?: string[];
      bindIfUnbound?: boolean;
    };

    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: body.accountId,
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const { accountId, accountName } = auth.ctx;

    const [binding] = await db
      .select()
      .from(fkExtBindings)
      .where(eq(fkExtBindings.accountId, accountId));

    // Compute SKU overlap % against known portal SKUs (orders + cost sheet)
    const sampleRaw = Array.isArray(body.sampleSkus) ? body.sampleSkus : [];
    const sampleClean = Array.from(new Set(sampleRaw.map(norm).filter(Boolean))).slice(0, 150);

    let skuMatchPct: number | null = null;
    let matchedSkuCount = 0;
    let knownPortalSkuCount = 0;

    if (sampleClean.length > 0) {
      const [orderSkus, costSkus] = await Promise.all([
        db.select({ sku: orders.sku }).from(orders).where(eq(orders.accountId, accountId)),
        db.select({ sku: skuCosts.sku }).from(skuCosts).where(eq(skuCosts.accountId, accountId)),
      ]);
      const portalSet = new Set<string>();
      for (const r of orderSkus) {
        const k = norm(r.sku);
        if (k) portalSet.add(k);
      }
      for (const r of costSkus) {
        const k = norm(r.sku);
        if (k) portalSet.add(k);
      }
      knownPortalSkuCount = portalSet.size;
      if (portalSet.size > 0) {
        matchedSkuCount = sampleClean.filter((s) => portalSet.has(s)).length;
        skuMatchPct = Number(((matchedSkuCount / sampleClean.length) * 100).toFixed(1));
      }
    }

    const noiseRe = /loading|connect with buyers|ask setu|notifications?|seller hub|search|help|orders?|payments?|listings?|inventory|growth|reports?|home|dashboard|beta|new customer|please wait/i;
    const rawName = (body.sellerName || "").trim();
    const cleanIncomingName = rawName && rawName.length >= 3 && rawName.length <= 48 && !noiseRe.test(rawName)
      ? rawName
      : null;

    const incomingId = norm(body.sellerId);
    const incomingName = norm(cleanIncomingName);
    const incomingGstin = norm(body.gstin);

    // Optional first-time bind when requested explicitly
    if (!binding && body.bindIfUnbound && (incomingId || incomingName || incomingGstin)) {
      const now = new Date();
      await db.insert(fkExtBindings).values({
        accountId,
        sellerId: body.sellerId?.trim() || null,
        sellerName: body.sellerName?.trim() || null,
        gstin: body.gstin?.trim()?.toUpperCase() || null,
        boundAt: now,
        updatedAt: now,
      });
    }

    const effectiveBinding = binding || null;
    let status: "matched" | "warning" | "mismatch" | "unbound" = "unbound";
    let message = "No Seller Hub store bound yet. Ask Admin to verify & bind this account on /seller-hub-sync.";

    if (effectiveBinding) {
      const bId = norm(effectiveBinding.sellerId);
      const bName = norm(effectiveBinding.sellerName);
      const bGstin = norm(effectiveBinding.gstin);

      const idMatches = bId && incomingId ? bId === incomingId : null;
      const gstinMatches = bGstin && incomingGstin ? bGstin === incomingGstin : null;
      const nameMatches =
        bName && incomingName
          ? bName === incomingName || bName.includes(incomingName) || incomingName.includes(bName)
          : null;

      if (gstinMatches === false || idMatches === false) {
        status = "mismatch";
        message = `BLOCKED: Key is locked to ${accountName} (${effectiveBinding.sellerName || effectiveBinding.sellerId || effectiveBinding.gstin}), but Seller Hub tab looks like ${body.sellerName || body.sellerId || body.gstin || "another account"}.`;
      } else if (nameMatches === false && (skuMatchPct === null || skuMatchPct < 70)) {
        status = "mismatch";
        message = `BLOCKED: Store name mismatch (${body.sellerName || "Unknown"} vs bound ${effectiveBinding.sellerName || accountName}) and low SKU match (${skuMatchPct ?? 0}%).`;
      } else if (skuMatchPct !== null && skuMatchPct < 70) {
        status = "warning";
        message = `Partial SKU match (${skuMatchPct}% — ${matchedSkuCount}/${sampleClean.length}). Verify you are on the right store.`;
      } else if (gstinMatches === true || idMatches === true || nameMatches === true) {
        status = "matched";
        message = `Verified match for ${accountName}${skuMatchPct !== null ? ` • SKU Match ${skuMatchPct}%` : ""}.`;
      } else if (skuMatchPct !== null && skuMatchPct >= 70) {
        status = "matched";
        message = `Verified via SKU match (${skuMatchPct}% — ${matchedSkuCount}/${sampleClean.length}).`;
      } else {
        status = "warning";
        message = `Bound to ${effectiveBinding.sellerName || effectiveBinding.sellerId || effectiveBinding.gstin}. Open Seller Hub Earnings/Listings tab to verify live.`;
      }
    } else if (skuMatchPct !== null) {
      if (skuMatchPct >= 70) {
        status = "matched";
        message = `Strong SKU Match (${skuMatchPct}% — ${matchedSkuCount}/${sampleClean.length} match ${accountName}).`;
      } else {
        status = "warning";
        message = `Low SKU Match (${skuMatchPct}% — ${matchedSkuCount}/${sampleClean.length}). Account is not bound yet.`;
      }
    }

    // Latest uploaded report date for Data Freshness indicator
    const latestOrders = await db
      .select({ orderDate: orders.orderDate })
      .from(orders)
      .where(eq(orders.accountId, accountId));
    let latestPortalOrderDate: string | null = null;
    for (const o of latestOrders) {
      if (o.orderDate && (!latestPortalOrderDate || o.orderDate > latestPortalOrderDate)) {
        latestPortalOrderDate = o.orderDate;
      }
    }

    return NextResponse.json({
      ok: true,
      status,
      message,
      account: { id: accountId, name: accountName },
      binding: effectiveBinding,
      skuCheck: {
        sampled: sampleClean.length,
        matched: matchedSkuCount,
        knownPortalSkus: knownPortalSkuCount,
        skuMatchPct,
      },
      dataFreshness: {
        latestPortalOrderDate,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Identity check failed" },
      { status: 500 }
    );
  }
}
