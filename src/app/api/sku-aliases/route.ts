import { NextResponse } from "next/server";
import { eq, and, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { skuAliases } from "@/db/schema";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ error: "accountId required" }, { status: 400 });
    }
    const db = getDb();
    const rows = await db
      .select()
      .from(skuAliases)
      .where(eq(skuAliases.accountId, accountId))
      .orderBy(asc(skuAliases.aliasSku));
    return NextResponse.json({ items: rows });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load SKU aliases" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = String(body.accountId ?? "").trim();
    const aliasSku = String(body.aliasSku ?? "").trim();
    const canonicalSku = String(body.canonicalSku ?? "").trim();
    const note = body.note ? String(body.note).trim() : null;
    if (!accountId || !aliasSku || !canonicalSku) {
      return NextResponse.json(
        { error: "accountId, aliasSku and canonicalSku are required" },
        { status: 400 }
      );
    }
    const db = getDb();
    const existing = await db
      .select({ id: skuAliases.id })
      .from(skuAliases)
      .where(and(eq(skuAliases.accountId, accountId), eq(skuAliases.aliasSku, aliasSku)));
    if (existing.length > 0) {
      await db
        .update(skuAliases)
        .set({ canonicalSku, note, updatedAt: new Date() })
        .where(eq(skuAliases.id, existing[0].id));
    } else {
      const now = new Date();
      await db.insert(skuAliases).values({
        id: crypto.randomUUID(),
        accountId,
        aliasSku,
        canonicalSku,
        note,
        createdAt: now,
        updatedAt: now,
      });
    }
    invalidateAccountRawCache(accountId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save SKU alias" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const aliasSku = searchParams.get("aliasSku");
    if (!accountId || !aliasSku) {
      return NextResponse.json({ error: "accountId and aliasSku required" }, { status: 400 });
    }
    const db = getDb();
    await db.delete(skuAliases).where(and(eq(skuAliases.accountId, accountId), eq(skuAliases.aliasSku, aliasSku)));
    invalidateAccountRawCache(accountId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete SKU alias" },
      { status: 500 }
    );
  }
}