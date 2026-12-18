import { NextResponse } from "next/server";
import { eq, asc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  accounts,
  amzAccounts,
  amzUploadBatches,
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzSkuCosts,
  amzInventoryLedger,
} from "@/db/schema";
import { ensureAmzExtensionSchema } from "@/lib/amazon/ensure-schema";
import { generateAmzAccountToken, generateAmzWorkspaceToken } from "@/lib/amazon/ext-auth";

export async function GET() {
  try {
    await ensureAmzExtensionSchema();
    const db = getDb();

    let list = await db
      .select()
      .from(amzAccounts)
      .orderBy(asc(amzAccounts.createdAt));

    // One-time non-destructive copy of legacy marketplace='amazon' accounts (never alters Flipkart accounts)
    if (list.length === 0) {
      const legacy = await db
        .select()
        .from(accounts)
        .where(eq(accounts.marketplace, "amazon"));

      if (legacy.length > 0) {
        const migrated: (typeof amzAccounts.$inferInsert)[] = [];
        for (const a of legacy) {
          migrated.push({
            id: a.id,
            name: a.name,
            sellerId: null,
            marketplaceId: "A21TJRUUN4KGV",
            gstin: a.gstin,
            extToken: await generateAmzAccountToken(a.id),
            lastSyncedAt: null,
            isActive: a.isActive,
            createdAt: a.createdAt,
          });
        }
        await db.insert(amzAccounts).values(migrated);
        list = await db.select().from(amzAccounts).orderBy(asc(amzAccounts.createdAt));
      }
    }

    const workspaceToken = await generateAmzWorkspaceToken();
    return NextResponse.json({ accounts: list, workspaceToken });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Amazon accounts" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureAmzExtensionSchema();
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const sellerId = body.sellerId ? String(body.sellerId).trim().toUpperCase() : null;
    const gstin = body.gstin ? String(body.gstin).trim().toUpperCase() : null;
    const marketplaceId = body.marketplaceId ? String(body.marketplaceId).trim() : "A21TJRUUN4KGV";

    if (!name) {
      return NextResponse.json({ error: "Amazon store name is required" }, { status: 400 });
    }

    const db = getDb();
    const id = crypto.randomUUID();
    const extToken = await generateAmzAccountToken(id);
    const created = {
      id,
      name,
      sellerId,
      marketplaceId,
      gstin,
      extToken,
      lastSyncedAt: null,
      isActive: true,
      createdAt: new Date(),
    };

    await db.insert(amzAccounts).values(created);
    return NextResponse.json({ account: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create Amazon account" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await ensureAmzExtensionSchema();
    const body = await req.json();
    const id = String(body.id ?? "").trim();
    if (!id) return NextResponse.json({ error: "Missing account id" }, { status: 400 });

    const db = getDb();
    const [existing] = await db.select().from(amzAccounts).where(eq(amzAccounts.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Amazon account not found" }, { status: 404 });
    }

    const updates: Partial<typeof amzAccounts.$inferInsert> = {};
    if (body.name !== undefined) updates.name = String(body.name).trim() || existing.name;
    if (body.sellerId !== undefined) {
      updates.sellerId = body.sellerId ? String(body.sellerId).trim().toUpperCase() : null;
    }
    if (body.gstin !== undefined) {
      updates.gstin = body.gstin ? String(body.gstin).trim().toUpperCase() : null;
    }
    if (body.rotateToken === true) {
      updates.extToken = await generateAmzAccountToken(id);
    }

    await db.update(amzAccounts).set(updates).where(eq(amzAccounts.id, id));
    const [updated] = await db.select().from(amzAccounts).where(eq(amzAccounts.id, id));
    return NextResponse.json({ account: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update Amazon account" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    await ensureAmzExtensionSchema();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing Amazon account id" }, { status: 400 });

    const db = getDb();
    await db.batch([
      db.delete(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, id)),
      db.delete(amzSkuCosts).where(eq(amzSkuCosts.accountId, id)),
      db.delete(amzAds).where(eq(amzAds.accountId, id)),
      db.delete(amzReturns).where(eq(amzReturns.accountId, id)),
      db.delete(amzSettlementLines).where(eq(amzSettlementLines.accountId, id)),
      db.delete(amzOrders).where(eq(amzOrders.accountId, id)),
      db.delete(amzUploadBatches).where(eq(amzUploadBatches.accountId, id)),
      db.delete(amzAccounts).where(eq(amzAccounts.id, id)),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete Amazon account" },
      { status: 500 }
    );
  }
}
