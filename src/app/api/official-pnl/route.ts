import { NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { getDb } from "@/db";
import {
  fkOfficialPnlBatches,
  fkOfficialPnlSummaries,
  fkOfficialPnlSkus,
  fkOfficialPnlOrders,
} from "@/db/schema";
import { computeOfficialPnl } from "@/lib/official-pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const month = searchParams.get("month") || "all";
    const channel = searchParams.get("channel") || "all";
    const paymentMode = searchParams.get("paymentMode") || "all";

    if (!accountId) {
      return NextResponse.json({ error: "Missing accountId" }, { status: 400 });
    }

    const data = await computeOfficialPnl({ accountId, month, channel, paymentMode });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load official P&L reports" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const periodMonth = searchParams.get("periodMonth");

    if (!accountId) {
      return NextResponse.json({ error: "Missing accountId" }, { status: 400 });
    }

    const db = getDb();
    if (periodMonth) {
      await db.batch([
        db.delete(fkOfficialPnlOrders).where(and(eq(fkOfficialPnlOrders.accountId, accountId), eq(fkOfficialPnlOrders.periodMonth, periodMonth))),
        db.delete(fkOfficialPnlSkus).where(and(eq(fkOfficialPnlSkus.accountId, accountId), eq(fkOfficialPnlSkus.periodMonth, periodMonth))),
        db.delete(fkOfficialPnlSummaries).where(and(eq(fkOfficialPnlSummaries.accountId, accountId), eq(fkOfficialPnlSummaries.periodMonth, periodMonth))),
        db.delete(fkOfficialPnlBatches).where(and(eq(fkOfficialPnlBatches.accountId, accountId), eq(fkOfficialPnlBatches.periodMonth, periodMonth))),
      ]);
    } else {
      await db.batch([
        db.delete(fkOfficialPnlOrders).where(eq(fkOfficialPnlOrders.accountId, accountId)),
        db.delete(fkOfficialPnlSkus).where(eq(fkOfficialPnlSkus.accountId, accountId)),
        db.delete(fkOfficialPnlSummaries).where(eq(fkOfficialPnlSummaries.accountId, accountId)),
        db.delete(fkOfficialPnlBatches).where(eq(fkOfficialPnlBatches.accountId, accountId)),
      ]);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete official P&L data" },
      { status: 500 }
    );
  }
}
