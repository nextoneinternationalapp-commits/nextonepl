import { sql } from "drizzle-orm";
import { getDb } from "@/db";

let initialized = false;

/**
 * Ensures isolated Amazon tables/indexes exist in Turso even before manual db:push.
 * Never touches Flipkart tables.
 */
export async function ensureAmzExtensionSchema(): Promise<void> {
  if (initialized) return;
  const db = getDb();

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS amz_accounts (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      seller_id TEXT,
      marketplace_id TEXT NOT NULL DEFAULT 'A21TJRUUN4KGV',
      gstin TEXT,
      ext_token TEXT NOT NULL,
      last_synced_at INTEGER,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_accounts_seller ON amz_accounts (seller_id)`);
  await db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS uq_amz_accounts_token ON amz_accounts (ext_token)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_batches_acc_hash ON amz_upload_batches (account_id, file_hash)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_orders_acc_order_sku ON amz_orders (account_id, order_id, sku)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_settle_acc_sid ON amz_settlement_lines (account_id, settlement_id)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_returns_acc_order_sku ON amz_returns (account_id, order_id, sku)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_ads_acc_date_sku ON amz_ads (account_id, report_date, sku)`);
  await db.run(sql`CREATE INDEX IF NOT EXISTS idx_amz_ledger_acc_sku ON amz_inventory_ledger (account_id, sku)`);

  initialized = true;
}
