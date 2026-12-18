import { NextResponse } from "next/server";
import { computeNetEarningsDeepDive } from "@/lib/net-earnings-engine";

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

    const month = searchParams.get("month") || "all";
    const dateMode =
      searchParams.get("dateMode") === "settlement" ? "settlement" : "order";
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

    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to compute Net Earnings deep-dive",
      },
      { status: 500 }
    );
  }
}
