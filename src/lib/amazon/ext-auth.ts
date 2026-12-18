import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { amzAccounts } from "@/db/schema";
import { ensureAmzExtensionSchema } from "./ensure-schema";

function getSecret(): string {
  return process.env.NEXTON_AUTH_SECRET || "nexton-local-dev-secret";
}

async function hmacHex(payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Per-account token: nxamz_<accountId>.<hmac> */
export async function generateAmzAccountToken(accountId: string): Promise<string> {
  const payload = `amz:${accountId}:${Date.now().toString(36)}`;
  const sig = await hmacHex(payload);
  const b64 = Buffer.from(payload).toString("base64url");
  return `nxamz_${b64}.${sig}`;
}

/** Workspace token (allows extension to list & auto-match amz_accounts by Seller ID): nxamz_ws_<b64>.<hmac> */
export async function generateAmzWorkspaceToken(): Promise<string> {
  const payload = `amzws:${Date.now()}`;
  const sig = await hmacHex(payload);
  const b64 = Buffer.from(payload).toString("base64url");
  return `nxamz_ws_${b64}.${sig}`;
}

export interface VerifiedExtAuth {
  mode: "account" | "workspace";
  accountId: string | null;
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const alt = req.headers.get("x-extension-token");
  return alt ? alt.trim() : null;
}

/** Stateless cryptographic check (used in proxy.ts and API handlers). */
export async function verifyAmzExtTokenSignature(token: string | null | undefined): Promise<VerifiedExtAuth | null> {
  if (!token || !token.includes(".")) return null;
  const dotIdx = token.lastIndexOf(".");
  const prefixAndB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sig) return null;

  if (prefixAndB64.startsWith("nxamz_ws_")) {
    const b64 = prefixAndB64.slice("nxamz_ws_".length);
    let payload = "";
    try {
      payload = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
    } catch {
      return null;
    }
    if (!payload.startsWith("amzws:")) return null;
    const expected = await hmacHex(payload);
    return sig === expected ? { mode: "workspace", accountId: null } : null;
  }

  if (prefixAndB64.startsWith("nxamz_")) {
    const b64 = prefixAndB64.slice("nxamz_".length);
    let payload = "";
    try {
      payload = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
    } catch {
      return null;
    }
    if (!payload.startsWith("amz:")) return null;
    const parts = payload.split(":");
    if (parts.length < 2 || !parts[1]) return null;
    const expected = await hmacHex(payload);
    return sig === expected ? { mode: "account", accountId: parts[1] } : null;
  }

  return null;
}

/**
 * Resolves an authorized Amazon accountId for either:
 * - Cookie-authenticated portal browser session, OR
 * - Extension Bearer token (account-locked or workspace + requestedAccountId).
 */
export async function resolveAuthorizedAmzAccount(
  req: Request,
  requestedAccountId?: string | null
): Promise<{ ok: true; accountId: string; isExtension: boolean } | { ok: false; status: number; error: string }> {
  await ensureAmzExtensionSchema();
  const token = extractBearerToken(req);

  if (!token) {
    // Portal session cookie already verified by proxy.ts
    const accId = (requestedAccountId ?? "").trim();
    if (!accId) return { ok: false, status: 400, error: "Missing accountId" };
    return { ok: true, accountId: accId, isExtension: false };
  }

  const verified = await verifyAmzExtTokenSignature(token);
  if (!verified) {
    return { ok: false, status: 401, error: "Invalid extension token" };
  }

  const db = getDb();
  if (verified.mode === "account" && verified.accountId) {
    const [acc] = await db
      .select()
      .from(amzAccounts)
      .where(eq(amzAccounts.id, verified.accountId));
    if (!acc || !acc.isActive || acc.extToken !== token) {
      return { ok: false, status: 401, error: "Extension token revoked or inactive" };
    }
    if (requestedAccountId && requestedAccountId !== acc.id) {
      return { ok: false, status: 403, error: "Token is locked to a different Amazon account" };
    }
    return { ok: true, accountId: acc.id, isExtension: true };
  }

  // Workspace token: must specify a valid active amz_accounts id
  const accId = (requestedAccountId ?? "").trim();
  if (!accId) {
    return { ok: false, status: 400, error: "Missing accountId for workspace token" };
  }
  const [acc] = await db.select().from(amzAccounts).where(eq(amzAccounts.id, accId));
  if (!acc || !acc.isActive) {
    return { ok: false, status: 404, error: "Amazon account not found or inactive" };
  }
  return { ok: true, accountId: acc.id, isExtension: true };
}
