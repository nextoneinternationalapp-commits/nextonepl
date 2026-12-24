import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { fkEarningsSkuSnapshots, fkEarningsSubmissions } from "@/db/schema";
import { resolveAuthorizedFkAccount, sha256Hex } from "@/lib/flipkart/ext-auth";
import { computeAccountPnl } from "@/lib/pnl-engine";

export const maxDuration = 60;

interface IncomingMonth {
  periodMonth: string; // YYYY-MM
  sourceType?: "api_capture" | "dom_capture" | "manual";
  grossUnits?: number;
  grossSales?: number;
  returnsUnits?: number;
  returnsAndCancellations?: number;
  estimatedNetSales?: number;
  shopsyBuyerFees?: number;
  sellerFundedDiscount?: number;
  netUnits?: number;
  netSales?: number;
  feesAndCosts?: number;
  marketplaceFees?: Record<string, number> | null;
  serviceFees?: Record<string, number> | null;
  taxes?: number;
  rewardsAndSpf?: number;
  bankSettlement?: number;
  bankSettlementBadge?: number | null;
  inputTaxCredits?: number;
  netEarnings?: number;
  skuRows?: Array<{
    sku: string;
    grossUnits?: number;
    netUnits?: number;
    netSales?: number;
    bankSettlement?: number;
    netEarnings?: number;
    feesAndCosts?: number;
    adsCost?: number;
    cogsEstimated?: number | null;
    netProfitEstimated?: number | null;
  }>;
  raw?: unknown;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const intNum = (v: unknown): number => Math.round(num(v));

function monthDateBounds(ym: string): { startDate: string; endDate: string } {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    startDate: `${ym}-01`,
    endDate: `${ym}-${String(lastDay).padStart(2, "0")}`,
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      accountId?: string;
      months?: IncomingMonth[];
    };

    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: body.accountId,
      requireSubmit: true,
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const months = Array.isArray(body.months) ? body.months : [];
    if (months.length === 0) {
      return NextResponse.json({ error: "No months provided in payload" }, { status: 400 });
    }

    const db = getDb();
    const { accountId, keyId, keyLabel } = auth.ctx;

    // Fetch existing active/pending hashes to skip unchanged duplicates
    const existing = await db
      .select({
        id: fkEarningsSubmissions.id,
        periodMonth: fkEarningsSubmissions.periodMonth,
        status: fkEarningsSubmissions.status,
        payloadHash: fkEarningsSubmissions.payloadHash,
      })
      .from(fkEarningsSubmissions)
      .where(
        and(
          eq(fkEarningsSubmissions.accountId, accountId),
          inArray(fkEarningsSubmissions.status, ["pending", "approved"])
        )
      );

    const results: Array<{
      periodMonth: string;
      outcome: "submitted" | "skipped_unchanged" | "invalid";
      id?: string;
      reason?: string;
    }> = [];

    for (const m of months) {
      const ym = String(m.periodMonth || "").trim();
      if (!/^\d{4}-\d{2}$/.test(ym)) {
        results.push({ periodMonth: ym, outcome: "invalid", reason: "Invalid periodMonth (expected YYYY-MM)" });
        continue;
      }

      const normalized = {
        periodMonth: ym,
        grossUnits: intNum(m.grossUnits),
        grossSales: num(m.grossSales),
        returnsUnits: intNum(m.returnsUnits),
        returnsAndCancellations: num(m.returnsAndCancellations),
        estimatedNetSales: num(m.estimatedNetSales),
        shopsyBuyerFees: num(m.shopsyBuyerFees),
        sellerFundedDiscount: num(m.sellerFundedDiscount),
        netUnits: intNum(m.netUnits),
        netSales: num(m.netSales),
        feesAndCosts: num(m.feesAndCosts),
        marketplaceFees: m.marketplaceFees ?? null,
        serviceFees: m.serviceFees ?? null,
        taxes: num(m.taxes),
        rewardsAndSpf: num(m.rewardsAndSpf),
        bankSettlement: num(m.bankSettlement),
        bankSettlementBadge: m.bankSettlementBadge == null ? null : num(m.bankSettlementBadge),
        inputTaxCredits: num(m.inputTaxCredits),
        netEarnings: num(m.netEarnings),
      };

      const payloadHash = await sha256Hex(JSON.stringify(normalized));

      const sameExists = existing.find(
        (e) => e.periodMonth === ym && e.payloadHash === payloadHash
      );
      if (sameExists) {
        results.push({
          periodMonth: ym,
          outcome: "skipped_unchanged",
          id: sameExists.id,
          reason: `Matches existing ${sameExists.status} snapshot`,
        });
        continue;
      }

      // Auto-compute comparison diff vs Nexton's own P&L calculation for admin review
      let diffSummary: {
        nextonNetSales: number;
        nextonBankCash: number;
        nextonActualEarnings: number;
        deltaNetSales: number;
        deltaBankSettlement: number;
        deltaEarnings: number;
        flagged: boolean;
      } | null = null;

      try {
        const bounds = monthDateBounds(ym);
        const pnl = await computeAccountPnl({
          accountId,
          startDate: bounds.startDate,
          endDate: bounds.endDate,
          dateMode: "order",
        });
        const nxNetSales = Number(pnl.summary.netSales || 0);
        const nxBankCash = Number(pnl.summary.actualBankCash ?? pnl.summary.netSettlement ?? 0);
        const nxEarnings = Number(pnl.summary.actualEarnings ?? nxBankCash);
        const deltaNetSales = Number((normalized.netSales - nxNetSales).toFixed(2));
        const deltaBankSettlement = Number((normalized.bankSettlement - nxBankCash).toFixed(2));
        const deltaEarnings = Number((normalized.netEarnings - nxEarnings).toFixed(2));
        diffSummary = {
          nextonNetSales: nxNetSales,
          nextonBankCash: nxBankCash,
          nextonActualEarnings: nxEarnings,
          deltaNetSales,
          deltaBankSettlement,
          deltaEarnings,
          flagged: Math.abs(deltaBankSettlement) > 100 || Math.abs(deltaNetSales) > 500,
        };
      } catch {
        diffSummary = null;
      }

      const id = crypto.randomUUID();
      await db.insert(fkEarningsSubmissions).values({
        id,
        accountId,
        keyId,
        submittedByLabel: keyLabel,
        periodMonth: ym,
        status: "pending",
        sourceType: m.sourceType === "dom_capture" ? "dom_capture" : m.sourceType === "manual" ? "manual" : "api_capture",
        payloadHash,
        grossUnits: normalized.grossUnits,
        grossSales: normalized.grossSales,
        returnsUnits: normalized.returnsUnits,
        returnsAndCancellations: normalized.returnsAndCancellations,
        estimatedNetSales: normalized.estimatedNetSales,
        shopsyBuyerFees: normalized.shopsyBuyerFees,
        sellerFundedDiscount: normalized.sellerFundedDiscount,
        netUnits: normalized.netUnits,
        netSales: normalized.netSales,
        feesAndCosts: normalized.feesAndCosts,
        marketplaceFeesJson: normalized.marketplaceFees ? JSON.stringify(normalized.marketplaceFees) : null,
        serviceFeesJson: normalized.serviceFees ? JSON.stringify(normalized.serviceFees) : null,
        taxes: normalized.taxes,
        rewardsAndSpf: normalized.rewardsAndSpf,
        bankSettlement: normalized.bankSettlement,
        bankSettlementBadge: normalized.bankSettlementBadge,
        inputTaxCredits: normalized.inputTaxCredits,
        netEarnings: normalized.netEarnings,
        rawJson: m.raw ? JSON.stringify(m.raw).slice(0, 60000) : JSON.stringify(normalized),
        diffJson: diffSummary ? JSON.stringify(diffSummary) : null,
        submittedAt: new Date(),
      });

      if (Array.isArray(m.skuRows) && m.skuRows.length > 0) {
        const snapRows = m.skuRows
          .filter((s) => String(s.sku || "").trim() !== "")
          .slice(0, 500)
          .map((s) => ({
            id: crypto.randomUUID(),
            submissionId: id,
            accountId,
            periodMonth: ym,
            sku: String(s.sku).trim(),
            grossUnits: intNum(s.grossUnits),
            netUnits: intNum(s.netUnits),
            netSales: num(s.netSales),
            bankSettlement: num(s.bankSettlement),
            netEarnings: num(s.netEarnings),
            feesAndCosts: num(s.feesAndCosts),
            adsCost: num(s.adsCost),
            cogsEstimated: s.cogsEstimated == null ? null : num(s.cogsEstimated),
            netProfitEstimated: s.netProfitEstimated == null ? null : num(s.netProfitEstimated),
          }));
        if (snapRows.length > 0) {
          await db.insert(fkEarningsSkuSnapshots).values(snapRows);
        }
      }

      results.push({ periodMonth: ym, outcome: "submitted", id });
    }

    const submittedCount = results.filter((r) => r.outcome === "submitted").length;
    const skippedCount = results.filter((r) => r.outcome === "skipped_unchanged").length;

    return NextResponse.json({
      ok: true,
      submittedCount,
      skippedCount,
      results,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit earnings data" },
      { status: 500 }
    );
  }
}
