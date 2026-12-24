import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkReportSubmissions, orders, skuCosts } from "@/db/schema";
import { resolveAuthorizedFkAccount, sha256Hex } from "@/lib/flipkart/ext-auth";

export const maxDuration = 60;

function norm(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^SKU:\s*/i, "")
    .trim()
    .toLowerCase();
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      accountId?: string;
      fileName?: string;
      uploadType?: string;
      mimeType?: string;
      contentBase64?: string;
      rowCount?: number;
      dateFrom?: string | null;
      dateTo?: string | null;
      sampleSkus?: string[];
      identityStatus?: string;
      meta?: Record<string, unknown>;
    };

    const auth = await resolveAuthorizedFkAccount(req, {
      requestedAccountId: body.accountId,
      requireSubmit: true,
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const fileName = String(body.fileName || "flipkart-report").trim();
    const contentBase64 = String(body.contentBase64 || "");
    if (!contentBase64) {
      return NextResponse.json({ error: "Report contentBase64 is required" }, { status: 400 });
    }

    // Soft guard: max ~6 MB base64 payload per submission
    if (contentBase64.length > 8_000_000) {
      return NextResponse.json(
        { error: "Report exceeds 6MB auto-sync limit. Upload it directly via /uploads." },
        { status: 413 }
      );
    }

    const fileHash = await sha256Hex(contentBase64);
    const db = getDb();
    const { accountId, keyId, keyLabel } = auth.ctx;

    const [dup] = await db
      .select({ id: fkReportSubmissions.id, status: fkReportSubmissions.status })
      .from(fkReportSubmissions)
      .where(
        and(
          eq(fkReportSubmissions.accountId, accountId),
          eq(fkReportSubmissions.fileHash, fileHash)
        )
      );

    if (dup && (dup.status === "pending" || dup.status === "approved")) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        status: dup.status,
        id: dup.id,
        message: `Report already exists (${dup.status}).`,
      });
    }

    // Calculate SKU overlap % if sampleSkus were provided
    let skuMatchPct: number | null = null;
    const sample = Array.isArray(body.sampleSkus)
      ? Array.from(new Set(body.sampleSkus.map(norm).filter(Boolean))).slice(0, 120)
      : [];
    if (sample.length > 0) {
      const [ordSkus, cSkus] = await Promise.all([
        db.select({ sku: orders.sku }).from(orders).where(eq(orders.accountId, accountId)),
        db.select({ sku: skuCosts.sku }).from(skuCosts).where(eq(skuCosts.accountId, accountId)),
      ]);
      const known = new Set<string>();
      for (const r of ordSkus) known.add(norm(r.sku));
      for (const r of cSkus) known.add(norm(r.sku));
      if (known.size > 0) {
        const hits = sample.filter((s) => known.has(s)).length;
        skuMatchPct = Number(((hits / sample.length) * 100).toFixed(1));
      }
    }

    const allowedTypes = ["orders", "payments", "ads", "ad_orders", "unknown"];
    const uploadType = allowedTypes.includes(String(body.uploadType || ""))
      ? String(body.uploadType)
      : "unknown";

    const id = crypto.randomUUID();
    const fileSizeBytes = Math.round((contentBase64.length * 3) / 4);

    await db.insert(fkReportSubmissions).values({
      id,
      accountId,
      keyId,
      submittedByLabel: keyLabel,
      fileName,
      uploadType,
      mimeType: body.mimeType || "application/octet-stream",
      fileSizeBytes,
      fileHash,
      rowCount: Math.max(0, Math.round(Number(body.rowCount || 0))),
      dateFrom: body.dateFrom || null,
      dateTo: body.dateTo || null,
      skuMatchPct,
      identityStatus: body.identityStatus || "unbound",
      status: "pending",
      contentBase64,
      metaJson: body.meta ? JSON.stringify(body.meta) : null,
      submittedAt: new Date(),
    });

    return NextResponse.json({
      ok: true,
      id,
      duplicate: false,
      uploadType,
      skuMatchPct,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit report" },
      { status: 500 }
    );
  }
}
