import { NextResponse } from "next/server";
import { computeAmazonPnl } from "@/lib/amazon/pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const month = searchParams.get("month") || "all";
    if (!accountId) {
      return NextResponse.json({ error: "Missing accountId" }, { status: 400 });
    }
    const result = await computeAmazonPnl(accountId, month);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
