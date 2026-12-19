import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { amzAds } from "@/db/schema";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedAccountId = searchParams.get("accountId");
    const month = searchParams.get("month") || "all";

    const auth = await resolveAuthorizedAmzAccount(req, requestedAccountId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(amzAds)
      .where(eq(amzAds.accountId, auth.accountId));

    const monthSet = new Set<string>();
    for (const r of rows) {
      const m = (r.reportDate ?? "").slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) monthSet.add(m);
    }
    const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

    const filtered = rows.filter((r) => {
      if (!month || month === "all") return true;
      return (r.reportDate ?? "").startsWith(month);
    });

    const bySku = new Map<
      string,
      {
        sku: string;
        campaigns: Set<string>;
        impressions: number;
        clicks: number;
        orders: number;
        adSpend: number;
        adSales: number;
      }
    >();

    const byCampaign = new Map<
      string,
      {
        campaignName: string;
        skus: Set<string>;
        impressions: number;
        clicks: number;
        orders: number;
        adSpend: number;
        adSales: number;
      }
    >();

    let totalSpend = 0;
    let totalSales = 0;
    let totalImpressions = 0;
    let totalClicks = 0;
    let totalOrders = 0;

    for (const r of filtered) {
      totalSpend += r.adSpend;
      totalSales += r.adSales;
      totalImpressions += r.impressions;
      totalClicks += r.clicks;
      totalOrders += r.orders;

      const skuKey = (r.sku || "UNATTRIBUTED").trim();
      const sEntry = bySku.get(skuKey.toLowerCase()) ?? {
        sku: skuKey,
        campaigns: new Set<string>(),
        impressions: 0,
        clicks: 0,
        orders: 0,
        adSpend: 0,
        adSales: 0,
      };
      if (r.campaignName) sEntry.campaigns.add(r.campaignName);
      sEntry.impressions += r.impressions;
      sEntry.clicks += r.clicks;
      sEntry.orders += r.orders;
      sEntry.adSpend += r.adSpend;
      sEntry.adSales += r.adSales;
      bySku.set(skuKey.toLowerCase(), sEntry);

      const campKey = (r.campaignName || "Unnamed Campaign").trim();
      const cEntry = byCampaign.get(campKey.toLowerCase()) ?? {
        campaignName: campKey,
        skus: new Set<string>(),
        impressions: 0,
        clicks: 0,
        orders: 0,
        adSpend: 0,
        adSales: 0,
      };
      if (r.sku) cEntry.skus.add(r.sku);
      cEntry.impressions += r.impressions;
      cEntry.clicks += r.clicks;
      cEntry.orders += r.orders;
      cEntry.adSpend += r.adSpend;
      cEntry.adSales += r.adSales;
      byCampaign.set(campKey.toLowerCase(), cEntry);
    }

    const skuAds = Array.from(bySku.values())
      .map((s) => ({
        sku: s.sku,
        campaignCount: s.campaigns.size,
        impressions: s.impressions,
        clicks: s.clicks,
        ctr: s.impressions > 0 ? Number(((s.clicks / s.impressions) * 100).toFixed(2)) : 0,
        orders: s.orders,
        adSpend: Number(s.adSpend.toFixed(2)),
        adSales: Number(s.adSales.toFixed(2)),
        acos: s.adSales > 0 ? Number(((s.adSpend / s.adSales) * 100).toFixed(1)) : null,
        roas: s.adSpend > 0 ? Number((s.adSales / s.adSpend).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.adSpend - a.adSpend);

    const campaignAds = Array.from(byCampaign.values())
      .map((c) => ({
        campaignName: c.campaignName,
        skuCount: c.skus.size,
        impressions: c.impressions,
        clicks: c.clicks,
        ctr: c.impressions > 0 ? Number(((c.clicks / c.impressions) * 100).toFixed(2)) : 0,
        orders: c.orders,
        adSpend: Number(c.adSpend.toFixed(2)),
        adSales: Number(c.adSales.toFixed(2)),
        acos: c.adSales > 0 ? Number(((c.adSpend / c.adSales) * 100).toFixed(1)) : null,
        roas: c.adSpend > 0 ? Number((c.adSales / c.adSpend).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.adSpend - a.adSpend);

    return NextResponse.json({
      ok: true,
      month,
      availableMonths,
      summary: {
        totalSpend: Number(totalSpend.toFixed(2)),
        totalSales: Number(totalSales.toFixed(2)),
        totalImpressions,
        totalClicks,
        totalOrders,
        ctr: totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0,
        acos: totalSales > 0 ? Number(((totalSpend / totalSales) * 100).toFixed(1)) : 0,
        roas: totalSpend > 0 ? Number((totalSales / totalSpend).toFixed(2)) : 0,
      },
      skuAds,
      campaignAds,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Amazon ads metrics" },
      { status: 500 }
    );
  }
}
