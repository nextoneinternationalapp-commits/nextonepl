import { NextResponse } from "next/server";
import { computeAmazonPnl } from "@/lib/amazon/pnl-engine";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || "all";
    const dateMode = searchParams.get("dateMode") === "settlement" ? "settlement" : "order";
    const hideUncosted = searchParams.get("hideUncosted") === "true";

    const auth = await resolveAuthorizedAmzAccount(req, searchParams.get("accountId"));
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await computeAmazonPnl(auth.accountId, month, { dateMode, hideUncosted });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
