import { NextResponse } from "next/server";
import { computeAmazonCohorts } from "@/lib/amazon/pnl-engine";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await resolveAuthorizedAmzAccount(req, searchParams.get("accountId"));
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const result = await computeAmazonCohorts(auth.accountId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute Amazon cohorts" },
      { status: 500 }
    );
  }
}
