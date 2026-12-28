import { NextResponse } from "next/server";
import { computeAmazonAdsDeepDive } from "@/lib/amazon/ads-and-actions";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || "all";
    const maxReturnPct = Number(searchParams.get("maxReturnPct"));
    const minProfitMarginPct = Number(searchParams.get("minProfitMarginPct"));
    const zeroSalesSpend = Number(searchParams.get("zeroSalesSpend"));

    const auth = await resolveAuthorizedAmzAccount(req, searchParams.get("accountId"));
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await computeAmazonAdsDeepDive(auth.accountId, month, {
      maxReturnPct: Number.isFinite(maxReturnPct) && maxReturnPct > 0 ? maxReturnPct : undefined,
      minProfitMarginPct: Number.isFinite(minProfitMarginPct) ? minProfitMarginPct : undefined,
      zeroSalesSpend: Number.isFinite(zeroSalesSpend) && zeroSalesSpend >= 0 ? zeroSalesSpend : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Amazon ads metrics" },
      { status: 500 }
    );
  }
}
