import { NextResponse } from "next/server";
import { eq, desc } from "drizzle-orm";
import { getDb } from "@/db";
import { uploadBatches, orders, settlements, adsReports, fkAccountAdjustments } from "@/db/schema";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");

    const db = getDb();
    const batches = accountId
      ? await db
          .select()
          .from(uploadBatches)
          .where(eq(uploadBatches.accountId, accountId))
          .orderBy(desc(uploadBatches.uploadedAt))
      : await db
          .select()
          .from(uploadBatches)
          .orderBy(desc(uploadBatches.uploadedAt));

    return NextResponse.json({ batches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load batches" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const accountId = searchParams.get("accountId");
    const reset = searchParams.get("reset") === "true";

    const db = getDb();
    if (reset && accountId) {
      await Promise.all([
        db.delete(orders).where(eq(orders.accountId, accountId)),
        db.delete(settlements).where(eq(settlements.accountId, accountId)),
        db.delete(adsReports).where(eq(adsReports.accountId, accountId)),
        db.delete(fkAccountAdjustments).where(eq(fkAccountAdjustments.accountId, accountId)),
        db.delete(uploadBatches).where(eq(uploadBatches.accountId, accountId)),
      ]);
      return NextResponse.json({ ok: true, reset: true });
    }

    if (!id) {
      return NextResponse.json({ error: "Missing batch id" }, { status: 400 });
    }
    await db.delete(uploadBatches).where(eq(uploadBatches.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete batch" },
      { status: 500 }
    );
  }
}
