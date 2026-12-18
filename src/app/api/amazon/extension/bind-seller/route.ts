import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { amzAccounts } from "@/db/schema";
import { resolveAuthorizedAmzAccount } from "@/lib/amazon/ext-auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const sellerId = String(body.sellerId ?? "").trim().toUpperCase();
    if (!sellerId) {
      return NextResponse.json({ error: "Missing sellerId" }, { status: 400 });
    }

    const auth = await resolveAuthorizedAmzAccount(req, body.accountId ? String(body.accountId) : null);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const all = await db.select().from(amzAccounts);
    const conflict = all.find((a) => a.sellerId && a.sellerId.toUpperCase() === sellerId && a.id !== auth.accountId);
    if (conflict) {
      return NextResponse.json(
        {
          error: `Seller ID ${sellerId} is already bound to "${conflict.name}". Select that account or unbind it first.`,
          conflictAccountId: conflict.id,
          conflictAccountName: conflict.name,
        },
        { status: 409 }
      );
    }

    await db
      .update(amzAccounts)
      .set({ sellerId })
      .where(eq(amzAccounts.id, auth.accountId));

    const [updated] = await db.select().from(amzAccounts).where(eq(amzAccounts.id, auth.accountId));
    return NextResponse.json({ ok: true, account: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bind failed" },
      { status: 500 }
    );
  }
}
