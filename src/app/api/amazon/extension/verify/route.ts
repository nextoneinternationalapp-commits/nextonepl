import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { amzAccounts } from "@/db/schema";
import { ensureAmzExtensionSchema } from "@/lib/amazon/ensure-schema";
import { extractBearerToken, verifyAmzExtTokenSignature } from "@/lib/amazon/ext-auth";

export async function GET(req: Request) {
  try {
    await ensureAmzExtensionSchema();
    const db = getDb();
    const token = extractBearerToken(req);

    const allAccounts = await db
      .select({
        id: amzAccounts.id,
        name: amzAccounts.name,
        sellerId: amzAccounts.sellerId,
        marketplaceId: amzAccounts.marketplaceId,
        gstin: amzAccounts.gstin,
        lastSyncedAt: amzAccounts.lastSyncedAt,
        isActive: amzAccounts.isActive,
      })
      .from(amzAccounts)
      .orderBy(asc(amzAccounts.createdAt));

    if (!token) {
      // Portal session already verified by proxy.ts
      return NextResponse.json({
        ok: true,
        mode: "portal",
        boundAccountId: null,
        accounts: allAccounts.filter((a) => a.isActive),
      });
    }

    const verified = await verifyAmzExtTokenSignature(token);
    if (!verified) {
      return NextResponse.json({ error: "Invalid extension token" }, { status: 401 });
    }

    if (verified.mode === "account" && verified.accountId) {
      const [acc] = await db
        .select()
        .from(amzAccounts)
        .where(eq(amzAccounts.id, verified.accountId));
      if (!acc || !acc.isActive || acc.extToken !== token) {
        return NextResponse.json({ error: "Token revoked or account inactive" }, { status: 401 });
      }
      return NextResponse.json({
        ok: true,
        mode: "account",
        boundAccountId: acc.id,
        accounts: [
          {
            id: acc.id,
            name: acc.name,
            sellerId: acc.sellerId,
            marketplaceId: acc.marketplaceId,
            gstin: acc.gstin,
            lastSyncedAt: acc.lastSyncedAt,
            isActive: acc.isActive,
          },
        ],
      });
    }

    return NextResponse.json({
      ok: true,
      mode: "workspace",
      boundAccountId: null,
      accounts: allAccounts.filter((a) => a.isActive),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 }
    );
  }
}
