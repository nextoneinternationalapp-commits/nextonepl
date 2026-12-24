import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkEarningsSubmissions } from "@/db/schema";
import { ensureFkExtensionSchema } from "@/lib/flipkart/ensure-ext-schema";

function safeJson<T>(str: string | null | undefined): T | null {
  if (!str) return null;
  try {
    return JSON.parse(str) as T;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(fkEarningsSubmissions)
      .where(eq(fkEarningsSubmissions.accountId, accountId))
      .orderBy(desc(fkEarningsSubmissions.submittedAt));

    const hydrated = rows.map((r) => ({
      ...r,
      marketplaceFees: safeJson<Record<string, number>>(r.marketplaceFeesJson),
      serviceFees: safeJson<Record<string, number>>(r.serviceFeesJson),
      diff: safeJson<{
        nextonNetSales: number;
        nextonBankCash: number;
        nextonActualEarnings: number;
        deltaNetSales: number;
        deltaBankSettlement: number;
        deltaEarnings: number;
        flagged: boolean;
      }>(r.diffJson),
    }));

    const pending = hydrated.filter((r) => r.status === "pending");
    const approved = hydrated
      .filter((r) => r.status === "approved")
      .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));
    const history = hydrated.filter((r) => r.status === "rejected" || r.status === "superseded");

    const totals = approved.reduce(
      (acc, r) => ({
        monthsCount: acc.monthsCount + 1,
        grossUnits: acc.grossUnits + r.grossUnits,
        grossSales: acc.grossSales + r.grossSales,
        returnsUnits: acc.returnsUnits + r.returnsUnits,
        returnsAndCancellations: acc.returnsAndCancellations + r.returnsAndCancellations,
        estimatedNetSales: acc.estimatedNetSales + r.estimatedNetSales,
        shopsyBuyerFees: acc.shopsyBuyerFees + r.shopsyBuyerFees,
        sellerFundedDiscount: acc.sellerFundedDiscount + r.sellerFundedDiscount,
        netUnits: acc.netUnits + r.netUnits,
        netSales: acc.netSales + r.netSales,
        feesAndCosts: acc.feesAndCosts + r.feesAndCosts,
        taxes: acc.taxes + r.taxes,
        rewardsAndSpf: acc.rewardsAndSpf + r.rewardsAndSpf,
        bankSettlement: acc.bankSettlement + r.bankSettlement,
        inputTaxCredits: acc.inputTaxCredits + r.inputTaxCredits,
        netEarnings: acc.netEarnings + r.netEarnings,
      }),
      {
        monthsCount: 0,
        grossUnits: 0,
        grossSales: 0,
        returnsUnits: 0,
        returnsAndCancellations: 0,
        estimatedNetSales: 0,
        shopsyBuyerFees: 0,
        sellerFundedDiscount: 0,
        netUnits: 0,
        netSales: 0,
        feesAndCosts: 0,
        taxes: 0,
        rewardsAndSpf: 0,
        bankSettlement: 0,
        inputTaxCredits: 0,
        netEarnings: 0,
      }
    );

    return NextResponse.json({
      ok: true,
      pending,
      approved,
      history,
      totals,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load submissions" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const body = (await req.json()) as {
      accountId?: string;
      id?: string;
      action?: "approve" | "reject" | "approve_all_pending";
      reviewNote?: string;
    };

    const accountId = String(body.accountId || "").trim();
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const db = getDb();
    const now = new Date();

    if (body.action === "approve_all_pending") {
      const pendingRows = await db
        .select()
        .from(fkEarningsSubmissions)
        .where(
          and(
            eq(fkEarningsSubmissions.accountId, accountId),
            eq(fkEarningsSubmissions.status, "pending")
          )
        );
      // Group by month and approve the newest submission for each month
      const seen = new Set<string>();
      const sorted = [...pendingRows].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
      let approvedCount = 0;
      for (const row of sorted) {
        if (seen.has(row.periodMonth)) {
          await db
            .update(fkEarningsSubmissions)
            .set({ status: "superseded", reviewedAt: now, reviewNote: "Superseded by newer submission" })
            .where(eq(fkEarningsSubmissions.id, row.id));
          continue;
        }
        seen.add(row.periodMonth);
        await db
          .update(fkEarningsSubmissions)
          .set({ status: "superseded", reviewedAt: now })
          .where(
            and(
              eq(fkEarningsSubmissions.accountId, accountId),
              eq(fkEarningsSubmissions.periodMonth, row.periodMonth),
              eq(fkEarningsSubmissions.status, "approved")
            )
          );
        await db
          .update(fkEarningsSubmissions)
          .set({ status: "approved", reviewedAt: now, reviewNote: body.reviewNote?.trim() || "Bulk approved" })
          .where(eq(fkEarningsSubmissions.id, row.id));
        approvedCount++;
      }
      return NextResponse.json({ ok: true, approvedCount });
    }

    if (!body.id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const [target] = await db
      .select()
      .from(fkEarningsSubmissions)
      .where(and(eq(fkEarningsSubmissions.id, body.id), eq(fkEarningsSubmissions.accountId, accountId)));

    if (!target) {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    if (body.action === "approve") {
      // Mark any previous approved row for the same month as superseded
      await db
        .update(fkEarningsSubmissions)
        .set({ status: "superseded", reviewedAt: now })
        .where(
          and(
            eq(fkEarningsSubmissions.accountId, accountId),
            eq(fkEarningsSubmissions.periodMonth, target.periodMonth),
            eq(fkEarningsSubmissions.status, "approved")
          )
        );

      await db
        .update(fkEarningsSubmissions)
        .set({
          status: "approved",
          reviewedAt: now,
          reviewNote: body.reviewNote?.trim() || null,
        })
        .where(eq(fkEarningsSubmissions.id, target.id));

      return NextResponse.json({ ok: true, status: "approved" });
    }

    if (body.action === "reject") {
      await db
        .update(fkEarningsSubmissions)
        .set({
          status: "rejected",
          reviewedAt: now,
          reviewNote: body.reviewNote?.trim() || "Rejected by Admin",
        })
        .where(eq(fkEarningsSubmissions.id, target.id));

      return NextResponse.json({ ok: true, status: "rejected" });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review submission" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const accountId = searchParams.get("accountId");
    if (!id || !accountId) {
      return NextResponse.json({ error: "id and accountId are required" }, { status: 400 });
    }
    const db = getDb();
    await db
      .delete(fkEarningsSubmissions)
      .where(and(eq(fkEarningsSubmissions.id, id), eq(fkEarningsSubmissions.accountId, accountId)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete submission" },
      { status: 500 }
    );
  }
}
