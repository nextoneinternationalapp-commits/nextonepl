import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkEarningsSubmissions } from "@/db/schema";
import { resolveAuthorizedFkAccount } from "@/lib/flipkart/ext-auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: searchParams.get("accountId"),
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const rows = await db
      .select({
        id: fkEarningsSubmissions.id,
        periodMonth: fkEarningsSubmissions.periodMonth,
        status: fkEarningsSubmissions.status,
        sourceType: fkEarningsSubmissions.sourceType,
        payloadHash: fkEarningsSubmissions.payloadHash,
        netSales: fkEarningsSubmissions.netSales,
        bankSettlement: fkEarningsSubmissions.bankSettlement,
        netEarnings: fkEarningsSubmissions.netEarnings,
        submittedByLabel: fkEarningsSubmissions.submittedByLabel,
        submittedAt: fkEarningsSubmissions.submittedAt,
        reviewedAt: fkEarningsSubmissions.reviewedAt,
        reviewNote: fkEarningsSubmissions.reviewNote,
      })
      .from(fkEarningsSubmissions)
      .where(eq(fkEarningsSubmissions.accountId, auth.ctx.accountId))
      .orderBy(desc(fkEarningsSubmissions.submittedAt));

    // Latest status per month + approved hash map for fast delta checks
    const byMonth: Record<string, { latest: (typeof rows)[number]; approvedHash: string | null }> = {};
    for (const r of rows) {
      if (!byMonth[r.periodMonth]) {
        byMonth[r.periodMonth] = { latest: r, approvedHash: null };
      }
      if (r.status === "approved" && !byMonth[r.periodMonth].approvedHash) {
        byMonth[r.periodMonth].approvedHash = r.payloadHash;
      }
    }

    return NextResponse.json({
      ok: true,
      accountId: auth.ctx.accountId,
      accountName: auth.ctx.accountName,
      months: byMonth,
      recent: rows.slice(0, 40),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load sync status" },
      { status: 500 }
    );
  }
}
