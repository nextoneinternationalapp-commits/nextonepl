import { NextResponse } from "next/server";
import { computeAccountPnl } from "@/lib/pnl-engine";

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json(
        { error: "accountId is required" },
        { status: 400 }
      );
    }

    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;
    const dateMode =
      searchParams.get("dateMode") === "settlement" ? "settlement" : "order";
    const adsMode =
      searchParams.get("adsMode") === "payment" ? "payment" : "sku";
    const verifiedCostOnly = searchParams.get("verifiedCostOnly") === "true";
    const platformParam = searchParams.get("platform");
    const platform =
      platformParam === "flipkart" || platformParam === "shopsy"
        ? platformParam
        : "all";
    const includeTax = searchParams.get("includeTax") === "true";
    const settledOnly = searchParams.get("settledOnly") === "true";

    const result = await computeAccountPnl({
      accountId,
      startDate,
      endDate,
      dateMode,
      adsMode,
      verifiedCostOnly,
      platform,
      includeTax,
      settledOnly,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute P&L" },
      { status: 500 }
    );
  }
}
