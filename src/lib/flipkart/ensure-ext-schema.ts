import { sql } from "drizzle-orm";
import { getDb } from "@/db";

let initialized = false;

/**
 * Ensures isolated Flipkart Extension & Seller Hub Earnings Sync tables exist in Turso.
 * Safe and idempotent; never modifies existing orders, settlements, ads, or cost tables.
 */
export async function ensureFkExtensionSchema(): Promise<void> {
  if (initialized) return;
  const db = getDb();

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS fk_ext_keys (
      id TEXT PRIMARY KEY NOT NULL,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      token_prefix TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'read_and_submit',
      hide_cost_sheet INTEGER NOT NULL DEFAULT 0,
      portal_data_approved INTEGER NOT NULL DEFAULT 0,
      last_used_at INTEGER,
      revoked_at INTEGER,
      created_at INTEGER NOT NULL
    )
  `);
  await db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS uq_fk_ext_keys_hash ON fk_ext_keys (token_hash)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_ext_keys_account ON fk_ext_keys (account_id)`);

  // Safe migration for existing Turso tables created before portal_data_approved
  try {
    await db.run(sql`ALTER TABLE fk_ext_keys ADD COLUMN portal_data_approved INTEGER NOT NULL DEFAULT 0`);
  } catch {
    // Column already exists
  }

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS fk_earnings_submissions (
      id TEXT PRIMARY KEY NOT NULL,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      key_id TEXT,
      submitted_by_label TEXT NOT NULL,
      period_month TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      source_type TEXT NOT NULL DEFAULT 'api_capture',
      payload_hash TEXT NOT NULL,
      gross_units INTEGER NOT NULL DEFAULT 0,
      gross_sales REAL NOT NULL DEFAULT 0,
      returns_units INTEGER NOT NULL DEFAULT 0,
      returns_and_cancellations REAL NOT NULL DEFAULT 0,
      estimated_net_sales REAL NOT NULL DEFAULT 0,
      shopsy_buyer_fees REAL NOT NULL DEFAULT 0,
      seller_funded_discount REAL NOT NULL DEFAULT 0,
      net_units INTEGER NOT NULL DEFAULT 0,
      net_sales REAL NOT NULL DEFAULT 0,
      fees_and_costs REAL NOT NULL DEFAULT 0,
      marketplace_fees_json TEXT,
      service_fees_json TEXT,
      taxes REAL NOT NULL DEFAULT 0,
      rewards_and_spf REAL NOT NULL DEFAULT 0,
      bank_settlement REAL NOT NULL DEFAULT 0,
      bank_settlement_badge REAL,
      input_tax_credits REAL NOT NULL DEFAULT 0,
      net_earnings REAL NOT NULL DEFAULT 0,
      raw_json TEXT,
      diff_json TEXT,
      submitted_at INTEGER NOT NULL,
      reviewed_at INTEGER,
      review_note TEXT
    )
  `);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_earn_sub_acc_mo ON fk_earnings_submissions (account_id, period_month)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_earn_sub_acc_status ON fk_earnings_submissions (account_id, status)`);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS fk_ext_bindings (
      account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      seller_id TEXT,
      seller_name TEXT,
      gstin TEXT,
      bound_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS fk_report_submissions (
      id TEXT PRIMARY KEY NOT NULL,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      key_id TEXT,
      submitted_by_label TEXT NOT NULL,
      file_name TEXT NOT NULL,
      upload_type TEXT NOT NULL DEFAULT 'unknown',
      mime_type TEXT,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      file_hash TEXT NOT NULL,
      row_count INTEGER NOT NULL DEFAULT 0,
      date_from TEXT,
      date_to TEXT,
      sku_match_pct REAL,
      identity_status TEXT NOT NULL DEFAULT 'unbound',
      status TEXT NOT NULL DEFAULT 'pending',
      content_base64 TEXT,
      meta_json TEXT,
      review_note TEXT,
      submitted_at INTEGER NOT NULL,
      reviewed_at INTEGER
    )
  `);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_rep_sub_acc_status ON fk_report_submissions (account_id, status)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_rep_sub_acc_hash ON fk_report_submissions (account_id, file_hash)`);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS fk_earnings_sku_snapshots (
      id TEXT PRIMARY KEY NOT NULL,
      submission_id TEXT NOT NULL REFERENCES fk_earnings_submissions(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      period_month TEXT NOT NULL,
      sku TEXT NOT NULL,
      gross_units INTEGER NOT NULL DEFAULT 0,
      net_units INTEGER NOT NULL DEFAULT 0,
      net_sales REAL NOT NULL DEFAULT 0,
      bank_settlement REAL NOT NULL DEFAULT 0,
      net_earnings REAL NOT NULL DEFAULT 0,
      fees_and_costs REAL NOT NULL DEFAULT 0,
      ads_cost REAL NOT NULL DEFAULT 0,
      cogs_estimated REAL,
      net_profit_estimated REAL
    )
  `);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_earn_sku_sub ON fk_earnings_sku_snapshots (submission_id)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_fk_earn_sku_acc_mo ON fk_earnings_sku_snapshots (account_id, period_month)`);

  initialized = true;
}
