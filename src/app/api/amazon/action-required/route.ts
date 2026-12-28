import { NextResponse } from "next/server";
import { computeAmazonActionRequired } from "@/lib/amazon/ads-and-actions";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await resolveAuthorizedAmzAccount(req, searchParams.get("accountId"));
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const result = await computeAmazonActionRequired(auth.accountId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute Amazon action required" },
      { status: 500 }
    );
  }
}
