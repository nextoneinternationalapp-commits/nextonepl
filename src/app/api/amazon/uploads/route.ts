import { NextResponse } from "next/server";
import { eq, desc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzUploadBatches,
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzInventoryLedger,
} from "@/db/schema";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) return NextResponse.json({ batches: [] });
    const db = getDb();
    const batches = await db
      .select()
      .from(amzUploadBatches)
      .where(eq(amzUploadBatches.accountId, accountId))
      .orderBy(desc(amzUploadBatches.uploadedAt));
    return NextResponse.json({ batches });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) return NextResponse.json({ error: "Missing accountId" }, { status: 400 });
    const db = getDb();
    await db.batch([
      db.delete(amzOrders).where(eq(amzOrders.accountId, accountId)),
      db.delete(amzSettlementLines).where(eq(amzSettlementLines.accountId, accountId)),
      db.delete(amzReturns).where(eq(amzReturns.accountId, accountId)),
      db.delete(amzAds).where(eq(amzAds.accountId, accountId)),
      db.delete(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, accountId)),
      db.delete(amzUploadBatches).where(eq(amzUploadBatches.accountId, accountId)),
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
