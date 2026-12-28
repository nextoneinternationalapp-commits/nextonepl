import { NextResponse } from "next/server";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { fkExtKeys } from "@/db/schema";
import { ensureFkExtensionSchema } from "@/lib/flipkart/ensure-ext-schema";
import { generateFkAccountToken } from "@/lib/flipkart/ext-auth";

export async function GET(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const db = getDb();
    // Auto-clean any legacy soft-revoked rows so UI and DB stay clean
    await db
      .delete(fkExtKeys)
      .where(and(eq(fkExtKeys.accountId, accountId), isNotNull(fkExtKeys.revokedAt)));

    const keys = await db
      .select({
        id: fkExtKeys.id,
        accountId: fkExtKeys.accountId,
        label: fkExtKeys.label,
        tokenPrefix: fkExtKeys.tokenPrefix,
        scope: fkExtKeys.scope,
        hideCostSheet: fkExtKeys.hideCostSheet,
        portalDataApproved: fkExtKeys.portalDataApproved,
        lastUsedAt: fkExtKeys.lastUsedAt,
        revokedAt: fkExtKeys.revokedAt,
        createdAt: fkExtKeys.createdAt,
      })
      .from(fkExtKeys)
      .where(eq(fkExtKeys.accountId, accountId))
      .orderBy(desc(fkExtKeys.createdAt));

    return NextResponse.json({ ok: true, keys });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list keys" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const body = (await req.json()) as {
      accountId?: string;
      label?: string;
      scope?: "read_and_submit" | "read_only";
      hideCostSheet?: boolean;
    };

    const accountId = String(body.accountId || "").trim();
    const label = String(body.label || "").trim() || "Account Manager";
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const scope = body.scope === "read_only" ? "read_only" : "read_and_submit";
    const hideCostSheet = Boolean(body.hideCostSheet);
    const { token, tokenHash, tokenPrefix } = await generateFkAccountToken(accountId);
    const id = crypto.randomUUID();

    const db = getDb();
    await db.insert(fkExtKeys).values({
      id,
      accountId,
      label,
      tokenHash,
      tokenPrefix,
      scope,
      hideCostSheet,
      portalDataApproved: false,
      createdAt: new Date(),
    });

    return NextResponse.json({
      ok: true,
      token, // Returned once upon creation so Admin can copy & share it
      key: {
        id,
        accountId,
        label,
        tokenPrefix,
        scope,
        hideCostSheet,
        portalDataApproved: false,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: new Date(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create sync key" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const body = (await req.json()) as {
      id?: string;
      accountId?: string;
      action?: "revoke" | "toggle_cost" | "set_scope" | "toggle_portal_approval";
      hideCostSheet?: boolean;
      portalDataApproved?: boolean;
      scope?: "read_and_submit" | "read_only";
    };

    if (!body.id || !body.accountId) {
      return NextResponse.json({ error: "id and accountId are required" }, { status: 400 });
    }

    const db = getDb();
    if (body.action === "revoke") {
      await db
        .delete(fkExtKeys)
        .where(and(eq(fkExtKeys.id, body.id), eq(fkExtKeys.accountId, body.accountId)));
      return NextResponse.json({ ok: true, deleted: true });
    }

    if (body.action === "toggle_cost") {
      await db
        .update(fkExtKeys)
        .set({ hideCostSheet: Boolean(body.hideCostSheet) })
        .where(and(eq(fkExtKeys.id, body.id), eq(fkExtKeys.accountId, body.accountId)));
      return NextResponse.json({ ok: true });
    }

    if (body.action === "set_scope") {
      const nextScope = body.scope === "read_only" ? "read_only" : "read_and_submit";
      await db
        .update(fkExtKeys)
        .set({ scope: nextScope })
        .where(and(eq(fkExtKeys.id, body.id), eq(fkExtKeys.accountId, body.accountId)));
      return NextResponse.json({ ok: true });
    }

    if (body.action === "toggle_portal_approval") {
      await db
        .update(fkExtKeys)
        .set({ portalDataApproved: Boolean(body.portalDataApproved) })
        .where(and(eq(fkExtKeys.id, body.id), eq(fkExtKeys.accountId, body.accountId)));
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update key" },
      { status: 500 }
    );
  }
}
