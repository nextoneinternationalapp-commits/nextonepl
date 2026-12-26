import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts, fkExtKeys } from "@/db/schema";
import { ensureFkExtensionSchema } from "./ensure-ext-schema";

function getSecret(): string {
  return process.env.NEXTON_AUTH_SECRET || "nexton-local-dev-secret";
}

function bytesToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function sha256Hex(value: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return bytesToHex(digest);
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
  return bytesToHex(sigBuf);
}

/**
 * Generates an account-locked Flipkart Extension Sync Key: nxfk_<b64url>.<hmac>
 * Only valid for one specific Flipkart seller account.
 */
export async function generateFkAccountToken(accountId: string): Promise<{
  token: string;
  tokenHash: string;
  tokenPrefix: string;
}> {
  const nonce = crypto.randomUUID().slice(0, 8);
  const payload = `fk:${accountId}:${Date.now().toString(36)}:${nonce}`;
  const sig = await hmacHex(payload);
  const b64 = Buffer.from(payload).toString("base64url");
  const token = `nxfk_${b64}.${sig}`;
  const tokenHash = await sha256Hex(token);
  const tokenPrefix = `${token.slice(0, 12)}...${token.slice(-6)}`;
  return { token, tokenHash, tokenPrefix };
}

export interface VerifiedFkToken {
  accountId: string;
}

export function extractFkBearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const alt = req.headers.get("x-extension-token");
  return alt ? alt.trim() : null;
}

/** Stateless cryptographic check (used in proxy.ts and API routes). */
export async function verifyFkExtTokenSignature(
  token: string | null | undefined
): Promise<VerifiedFkToken | null> {
  if (!token || !token.startsWith("nxfk_") || !token.includes(".")) return null;
  const dotIdx = token.lastIndexOf(".");
  const prefixAndB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sig) return null;

  const b64 = prefixAndB64.slice("nxfk_".length);
  let payload = "";
  try {
    payload = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
  if (!payload.startsWith("fk:")) return null;
  const parts = payload.split(":");
  if (parts.length < 2 || !parts[1]) return null;
  const expected = await hmacHex(payload);
  return sig === expected ? { accountId: parts[1] } : null;
}

export interface AuthorizedFkContext {
  accountId: string;
  accountName: string;
  keyId: string | null;
  keyLabel: string;
  scope: "read_and_submit" | "read_only";
  hideCostSheet: boolean;
  portalDataApproved: boolean;
  isExtension: boolean;
}

/**
 * Authorizes a request coming from either:
 * - Flipkart Chrome Extension (`Authorization: Bearer nxfk_...`), OR
 * - Logged-in Nexton portal session cookie (verified by proxy.ts).
 */
export async function resolveAuthorizedFkAccount(
  req: Request,
  options?: { requestedAccountId?: string | null; requireSubmit?: boolean }
): Promise<{ ok: true; ctx: AuthorizedFkContext } | { ok: false; status: number; error: string }> {
  await ensureFkExtensionSchema();
  const db = getDb();
  const token = extractFkBearerToken(req);

  if (!token) {
    const accId = (options?.requestedAccountId ?? "").trim();
    if (!accId) return { ok: false, status: 400, error: "accountId is required" };
    const [acc] = await db.select().from(accounts).where(eq(accounts.id, accId));
    if (!acc) return { ok: false, status: 404, error: "Account not found" };
    return {
      ok: true,
      ctx: {
        accountId: acc.id,
        accountName: acc.name,
        keyId: null,
        keyLabel: "Portal Admin",
        scope: "read_and_submit",
        hideCostSheet: false,
        portalDataApproved: true,
        isExtension: false,
      },
    };
  }

  const verified = await verifyFkExtTokenSignature(token);
  if (!verified) {
    return { ok: false, status: 401, error: "Invalid Flipkart extension sync key" };
  }

  const tokenHash = await sha256Hex(token);
  const [keyRow] = await db.select().from(fkExtKeys).where(eq(fkExtKeys.tokenHash, tokenHash));
  if (!keyRow || keyRow.revokedAt) {
    return { ok: false, status: 401, error: "Sync key has been revoked or does not exist" };
  }
  if (keyRow.accountId !== verified.accountId) {
    return { ok: false, status: 401, error: "Sync key account mismatch" };
  }

  const [acc] = await db.select().from(accounts).where(eq(accounts.id, keyRow.accountId));
  if (!acc || !acc.isActive) {
    return { ok: false, status: 403, error: "Linked seller account is inactive or deleted" };
  }

  const scope = keyRow.scope === "read_only" ? "read_only" : "read_and_submit";
  if (options?.requireSubmit && scope !== "read_and_submit") {
    return { ok: false, status: 403, error: "This sync key is View-Only and cannot submit earnings data" };
  }

  // Non-blocking lastUsedAt heartbeat update
  db.update(fkExtKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(fkExtKeys.id, keyRow.id))
    .catch(() => {});

  return {
    ok: true,
    ctx: {
      accountId: acc.id,
      accountName: acc.name,
      keyId: keyRow.id,
      keyLabel: keyRow.label,
      scope,
      hideCostSheet: Boolean(keyRow.hideCostSheet),
      portalDataApproved: Boolean(keyRow.portalDataApproved),
      isExtension: true,
    },
  };
}
