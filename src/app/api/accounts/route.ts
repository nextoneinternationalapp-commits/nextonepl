import { NextResponse } from "next/server";
import { eq, asc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  accounts,
  orders,
  settlements,
  adsReports,
  skuCosts,
  skuAliases,
  uploadBatches,
  fkAccountAdjustments,
  fkAdOrders,
  fkOfficialPnlBatches,
  fkOfficialPnlSummaries,
  fkOfficialPnlSkus,
  fkOfficialPnlOrders,
  amzUploadBatches,
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzSkuCosts,
  amzInventoryLedger,
} from "@/db/schema";
import { invalidateAccountRawCache } from "@/lib/pnl-engine";

export async function GET() {
  try {
    const db = getDb();
    let list = await db
      .select()
      .from(accounts)
      .orderBy(asc(accounts.createdAt));

    if (list.length === 0) {
      const defaultAcc = {
        id: crypto.randomUUID(),
        name: "FLIP_SMT_01 F SIGNATE FK",
        marketplace: "flipkart",
        gstin: "",
        isActive: true,
        createdAt: new Date(),
      };
      await db.insert(accounts).values(defaultAcc);
      list = [defaultAcc];
    }

    return NextResponse.json({ accounts: list });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accounts" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const marketplace = String(body.marketplace ?? "flipkart").toLowerCase();
    const gstin = body.gstin ? String(body.gstin).trim() : null;

    if (!name) {
      return NextResponse.json(
        { error: "Account name is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const newAccount = {
      id: crypto.randomUUID(),
      name,
      marketplace,
      gstin,
      isActive: true,
      createdAt: new Date(),
    };

    await db.insert(accounts).values(newAccount);
    return NextResponse.json({ account: newAccount }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create account" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing account id" }, { status: 400 });
    }

    const db = getDb();
    await db.batch([
      db.delete(orders).where(eq(orders.accountId, id)),
      db.delete(settlements).where(eq(settlements.accountId, id)),
      db.delete(adsReports).where(eq(adsReports.accountId, id)),
      db.delete(skuCosts).where(eq(skuCosts.accountId, id)),
      db.delete(skuAliases).where(eq(skuAliases.accountId, id)),
      db.delete(uploadBatches).where(eq(uploadBatches.accountId, id)),
      db.delete(fkAccountAdjustments).where(eq(fkAccountAdjustments.accountId, id)),
      db.delete(fkAdOrders).where(eq(fkAdOrders.accountId, id)),
      db.delete(fkOfficialPnlOrders).where(eq(fkOfficialPnlOrders.accountId, id)),
      db.delete(fkOfficialPnlSkus).where(eq(fkOfficialPnlSkus.accountId, id)),
      db.delete(fkOfficialPnlSummaries).where(eq(fkOfficialPnlSummaries.accountId, id)),
      db.delete(fkOfficialPnlBatches).where(eq(fkOfficialPnlBatches.accountId, id)),
      db.delete(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, id)),
      db.delete(amzSkuCosts).where(eq(amzSkuCosts.accountId, id)),
      db.delete(amzAds).where(eq(amzAds.accountId, id)),
      db.delete(amzReturns).where(eq(amzReturns.accountId, id)),
      db.delete(amzSettlementLines).where(eq(amzSettlementLines.accountId, id)),
      db.delete(amzOrders).where(eq(amzOrders.accountId, id)),
      db.delete(amzUploadBatches).where(eq(amzUploadBatches.accountId, id)),
      db.delete(accounts).where(eq(accounts.id, id)),
    ]);
    invalidateAccountRawCache(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete account" },
      { status: 500 }
    );
  }
}
