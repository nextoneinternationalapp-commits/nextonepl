import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkEarningsSubmissions } from "@/db/schema";
import { resolveAuthorizedFkAccount } from "@/lib/flipkart/ext-auth";
import { fetchAccountRawData } from "@/lib/pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: searchParams.get("accountId"),
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { accountId, accountName, keyLabel, scope, hideCostSheet, portalDataApproved, isExtension } = auth.ctx;

    const raw = await fetchAccountRawData(accountId);
    const monthSet = new Set<string>();
    for (const o of raw.allRawOrders) {
      if (o.orderDate && /^\d{4}-\d{2}/.test(o.orderDate)) {
        monthSet.add(o.orderDate.slice(0, 7));
      }
    }
    const availableMonths = Array.from(monthSet).sort().reverse();

    const db = getDb();
    const recentSubs = await db
      .select({
        periodMonth: fkEarningsSubmissions.periodMonth,
        status: fkEarningsSubmissions.status,
        submittedAt: fkEarningsSubmissions.submittedAt,
      })
      .from(fkEarningsSubmissions)
      .where(eq(fkEarningsSubmissions.accountId, accountId))
      .orderBy(desc(fkEarningsSubmissions.submittedAt));

    const pendingCount = recentSubs.filter((s) => s.status === "pending").length;
    const approvedMonths = new Set(
      recentSubs.filter((s) => s.status === "approved").map((s) => s.periodMonth)
    ).size;

    return NextResponse.json({
      ok: true,
      mode: isExtension ? "extension" : "portal",
      account: {
        id: accountId,
        name: accountName,
      },
      key: {
        label: keyLabel,
        scope,
        hideCostSheet,
        portalDataApproved,
      },
      availableMonths,
      syncStats: {
        pendingCount,
        approvedMonths,
        totalSubmissions: recentSubs.length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 }
    );
  }
}
