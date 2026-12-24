import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fkReportSubmissions } from "@/db/schema";
import { ensureFkExtensionSchema } from "@/lib/flipkart/ensure-ext-schema";

export async function GET(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    const downloadId = searchParams.get("downloadId");

    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const db = getDb();

    // Direct download of stored report file for Admin inspection / manual upload
    if (downloadId) {
      const [row] = await db
        .select()
        .from(fkReportSubmissions)
        .where(
          and(
            eq(fkReportSubmissions.id, downloadId),
            eq(fkReportSubmissions.accountId, accountId)
          )
        );
      if (!row || !row.contentBase64) {
        return NextResponse.json({ error: "Report file not found" }, { status: 404 });
      }
      const buf = Buffer.from(row.contentBase64, "base64");
      return new NextResponse(buf, {
        headers: {
          "Content-Type": row.mimeType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${row.fileName.replace(/"/g, "")}"`,
        },
      });
    }

    const rows = await db
      .select({
        id: fkReportSubmissions.id,
        accountId: fkReportSubmissions.accountId,
        submittedByLabel: fkReportSubmissions.submittedByLabel,
        fileName: fkReportSubmissions.fileName,
        uploadType: fkReportSubmissions.uploadType,
        mimeType: fkReportSubmissions.mimeType,
        fileSizeBytes: fkReportSubmissions.fileSizeBytes,
        fileHash: fkReportSubmissions.fileHash,
        rowCount: fkReportSubmissions.rowCount,
        dateFrom: fkReportSubmissions.dateFrom,
        dateTo: fkReportSubmissions.dateTo,
        skuMatchPct: fkReportSubmissions.skuMatchPct,
        identityStatus: fkReportSubmissions.identityStatus,
        status: fkReportSubmissions.status,
        reviewNote: fkReportSubmissions.reviewNote,
        submittedAt: fkReportSubmissions.submittedAt,
        reviewedAt: fkReportSubmissions.reviewedAt,
      })
      .from(fkReportSubmissions)
      .where(eq(fkReportSubmissions.accountId, accountId))
      .orderBy(desc(fkReportSubmissions.submittedAt));

    return NextResponse.json({
      ok: true,
      pending: rows.filter((r) => r.status === "pending"),
      history: rows.filter((r) => r.status !== "pending"),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load report submissions" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const body = (await req.json()) as {
      accountId?: string;
      ids?: string[];
      action?: "approve" | "reject";
      reviewNote?: string;
    };

    const accountId = String(body.accountId || "").trim();
    const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean) : [];
    if (!accountId || ids.length === 0) {
      return NextResponse.json({ error: "accountId and ids[] are required" }, { status: 400 });
    }

    const db = getDb();
    const status = body.action === "approve" ? "approved" : "rejected";
    const now = new Date();

    for (const id of ids) {
      await db
        .update(fkReportSubmissions)
        .set({
          status,
          reviewedAt: now,
          reviewNote: body.reviewNote?.trim() || (status === "rejected" ? "Rejected by Admin" : null),
        })
        .where(
          and(
            eq(fkReportSubmissions.id, id),
            eq(fkReportSubmissions.accountId, accountId)
          )
        );
    }

    return NextResponse.json({ ok: true, status, count: ids.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update report submissions" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    await ensureFkExtensionSchema();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const accountId = searchParams.get("accountId");
    if (!id || !accountId) {
      return NextResponse.json({ error: "id and accountId are required" }, { status: 400 });
    }
    const db = getDb();
    await db
      .delete(fkReportSubmissions)
      .where(and(eq(fkReportSubmissions.id, id), eq(fkReportSubmissions.accountId, accountId)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete report" },
      { status: 500 }
    );
  }
}
