import { NextResponse } from "next/server";
import { computeNetEarningsDeepDive } from "@/lib/net-earnings-engine";
import { resolveAuthorizedFkAccount, sha256Hex } from "@/lib/flipkart/ext-auth";

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: searchParams.get("accountId"),
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { accountId, accountName, hideCostSheet, scope, keyLabel, portalDataApproved, isExtension } = auth.ctx;

    // Server-side Admin approval gate: extension cannot read Portal Verified data until approved
    if (isExtension && !portalDataApproved) {
      return NextResponse.json(
        {
          error: "Waiting for Admin approval. Ask your Admin to enable 'Approve Portal Data' for this key on /seller-hub-sync.",
          code: "AWAITING_APPROVAL",
          portalDataApproved: false,
        },
        { status: 403 }
      );
    }
    const month = searchParams.get("month") || "all";
    const dateMode = searchParams.get("dateMode") === "settlement" ? "settlement" : "order";
    const settledOnly = searchParams.get("settledOnly") === "true";

    const maxReturnPct = Number(searchParams.get("maxReturnPct") ?? 30);
    const minProfitMarginPct = Number(searchParams.get("minProfitMarginPct") ?? 5);
    const zeroSalesSpend = Number(searchParams.get("zeroSalesSpend") ?? 500);

    const data = await computeNetEarningsDeepDive({
      accountId,
      month,
      dateMode,
      settledOnly,
      thresholds: {
        maxReturnPct: Number.isFinite(maxReturnPct) ? maxReturnPct : 30,
        minProfitMarginPct: Number.isFinite(minProfitMarginPct) ? minProfitMarginPct : 5,
        zeroSalesSpend: Number.isFinite(zeroSalesSpend) ? zeroSalesSpend : 500,
      },
    });

    // Slim payload for lightning-fast Chrome Extension rendering (omit heavy orderEarnings)
    const skuRows = hideCostSheet
      ? data.skuEarnings.map((r) => ({ ...r, cogs: null }))
      : data.skuEarnings;

    const adSkuRows = hideCostSheet
      ? data.adsDeepDive.skuAds.map((r) => ({ ...r, skuCogs: null }))
      : data.adsDeepDive.skuAds;

    const adCampaignRows = data.adsDeepDive.campaignAds;

    const payload = {
      ok: true,
      account: { id: accountId, name: accountName },
      permissions: { scope, hideCostSheet, keyLabel },
      hasData: data.hasData,
      availableMonths: data.availableMonths,
      selectedMonth: data.selectedMonth,
      dateMode: data.dateMode,
      waterfall: hideCostSheet
        ? { ...data.waterfall, cogs: 0 }
        : data.waterfall,
      skuRows,
      adSkuRows,
      adCampaignRows,
      counts: {
        totalSkus: skuRows.length,
        profitSkus: skuRows.filter((r) => (r.netProfit ?? r.preCogsEarning) > 0).length,
        lossSkus: skuRows.filter((r) => (r.netProfit ?? r.preCogsEarning) < 0).length,
        missingCostSkus: skuRows.filter((r) => !r.hasCost).length,
        adSkus: adSkuRows.length,
        campaigns: adCampaignRows.length,
      },
      generatedAt: Date.now(),
    };

    // Content-based ETag (excluding volatile generatedAt timestamp)
    const hashInput = JSON.stringify({
      ...payload,
      generatedAt: undefined,
    });
    const etag = `"${(await sha256Hex(hashInput)).slice(0, 24)}"`;
    const ifNoneMatch = req.headers.get("if-none-match");

    if (ifNoneMatch && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "private, max-age=0, must-revalidate",
        },
      });
    }

    return NextResponse.json(payload, {
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load extension metrics" },
      { status: 500 }
    );
  }
}
