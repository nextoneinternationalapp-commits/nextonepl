import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkExtBindings } from "@/db/schema";
import { ensureFkExtensionSchema } from "@/lib/flipkart/ensure-ext-schema";

export async function GET(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }
    const db = getDb();
    const [binding] = await db
      .select()
      .from(fkExtBindings)
      .where(eq(fkExtBindings.accountId, accountId));
    return NextResponse.json({ ok: true, binding: binding || null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load binding" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const body = (await req.json()) as {
      accountId?: string;
      sellerId?: string | null;
      sellerName?: string | null;
      gstin?: string | null;
    };
    const accountId = String(body.accountId || "").trim();
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const db = getDb();
    const now = new Date();
    const [existing] = await db
      .select()
      .from(fkExtBindings)
      .where(eq(fkExtBindings.accountId, accountId));

    const values = {
      sellerId: body.sellerId?.trim() || null,
      sellerName: body.sellerName?.trim() || null,
      gstin: body.gstin?.trim()?.toUpperCase() || null,
      updatedAt: now,
    };

    if (existing) {
      await db.update(fkExtBindings).set(values).where(eq(fkExtBindings.accountId, accountId));
    } else {
      await db.insert(fkExtBindings).values({
        accountId,
        ...values,
        boundAt: now,
      });
    }

    const [updated] = await db
      .select()
      .from(fkExtBindings)
      .where(eq(fkExtBindings.accountId, accountId));

    return NextResponse.json({ ok: true, binding: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save binding" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }
    const db = getDb();
    await db.delete(fkExtBindings).where(eq(fkExtBindings.accountId, accountId));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to unbind account" },
      { status: 500 }
    );
  }
}
