import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  marketplace: text("marketplace").notNull().default("flipkart"), // flipkart | meesho | amazon
  gstin: text("gstin"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const uploadBatches = sqliteTable(
  "upload_batches",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    uploadType: text("upload_type").notNull(), // orders | payments | ads | cost_sheet
    fileName: text("file_name").notNull(),
    rowCount: integer("row_count").notNull().default(0),
    status: text("status").notNull().default("completed"), // processing | completed | failed | duplicate
    errorMessage: text("error_message"),
    fileHash: text("file_hash"),
    metaJson: text("meta_json"),
    uploadedAt: integer("uploaded_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    index("idx_batches_account").on(table.accountId),
    index("idx_batches_account_hash").on(table.accountId, table.fileHash),
  ]
);

export const skuCosts = sqliteTable(
  "sku_costs",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    productName: text("product_name"),
    productCost: real("product_cost").notNull().default(0),
    packagingCost: real("packaging_cost").notNull().default(0),
    freightIn: real("freight_in"),
    labourCost: real("labour_cost"),
    otherCost: real("other_cost"),
    sellingGstPct: real("selling_gst_pct").notNull().default(18),
    purchaseGstPct: real("purchase_gst_pct").notNull().default(18),
    packagingGstPct: real("packaging_gst_pct").notNull().default(18),
    isCostWithGst: integer("is_cost_with_gst", { mode: "boolean" }).notNull().default(false),
    returnLossPct: real("return_loss_pct").notNull().default(0),
    rtoPackagingLoss: real("rto_packaging_loss").notNull().default(0),
    actualWeightGrams: real("actual_weight_grams"),
    validFrom: text("valid_from"), // YYYY-MM-DD optional
    validTo: text("valid_to"),     // YYYY-MM-DD optional
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [index("idx_sku_costs_acc_sku").on(table.accountId, table.sku)]
);

export const skuAliases = sqliteTable(
  "sku_aliases",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    aliasSku: text("alias_sku").notNull(),      // normalized alias seen in reports
    canonicalSku: text("canonical_sku").notNull(), // normalized canonical SKU/cost-sheet SKU
    note: text("note"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_sku_alias_account_alias").on(table.accountId, table.aliasSku),
    index("idx_sku_alias_account_canonical").on(table.accountId, table.canonicalSku),
  ]
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => uploadBatches.id, { onDelete: "cascade" }),
    orderId: text("order_id").notNull(),
    orderItemId: text("order_item_id").notNull(),
    sku: text("sku").notNull(),
    orderDate: text("order_date").notNull(), // YYYY-MM-DD
    status: text("status").notNull(), // DELIVERED | RTO | RETURNED | REPLACEMENT | CANCELLED | READY_TO_SHIP
    quantity: integer("quantity").notNull().default(1),
    grossSales: real("gross_sales").notNull().default(0),
    returnSales: real("return_sales").notNull().default(0),
    offerAmount: real("offer_amount").notNull().default(0),
    sellerOfferShare: real("seller_offer_share").notNull().default(0),
    fulfilmentSource: text("fulfilment_source"), // Flipkart | Shopsy | FBF | Non-FBF
    state: text("state"),
    pincode: text("pincode"),
    rawJson: text("raw_json"),
  },
  (table) => [
    index("idx_orders_account_date").on(table.accountId, table.orderDate),
    index("idx_orders_item_id").on(table.orderItemId),
    uniqueIndex("uq_orders_account_item").on(table.accountId, table.orderItemId),
  ]
);

export const settlements = sqliteTable(
  "settlements",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => uploadBatches.id, { onDelete: "cascade" }),
    orderItemId: text("order_item_id").notNull(),
    orderId: text("order_id"),
    settlementDate: text("settlement_date"), // YYYY-MM-DD
    settlementValue: real("settlement_value").notNull().default(0),
    saleAmount: real("sale_amount").notNull().default(0),
    refundAmount: real("refund_amount").notNull().default(0),
    totalOfferAmount: real("total_offer_amount").notNull().default(0),
    myShare: real("my_share").notNull().default(0),
    customerAddons: real("customer_addons").notNull().default(0),
    offerAdjustments: real("offer_adjustments").notNull().default(0),
    marketplaceFee: real("marketplace_fee").notNull().default(0),
    commissionFee: real("commission_fee").notNull().default(0),
    fixedFee: real("fixed_fee").notNull().default(0),
    collectionFee: real("collection_fee").notNull().default(0),
    shippingFee: real("shipping_fee").notNull().default(0),
    reverseShippingFee: real("reverse_shipping_fee").notNull().default(0),
    gstOnFees: real("gst_on_fees").notNull().default(0),
    tcs: real("tcs").notNull().default(0),
    tds: real("tds").notNull().default(0),
    claimPayment: real("claim_payment").notNull().default(0),
    chargedWeightGrams: real("charged_weight_grams"),
    rawJson: text("raw_json"),
  },
  (table) => [
    index("idx_settlements_account_date").on(table.accountId, table.settlementDate),
    index("idx_settlements_item_id").on(table.orderItemId),
  ]
);

export const adsReports = sqliteTable(
  "ads_reports",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => uploadBatches.id, { onDelete: "cascade" }),
    reportType: text("report_type").notNull().default("PLA"), // PLA | PCA | GOOGLE
    campaignName: text("campaign_name"),
    sku: text("sku"),
    reportDate: text("report_date"), // YYYY-MM-DD
    views: integer("views").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    unitsSold: integer("units_sold").notNull().default(0),
    adSpend: real("ad_spend").notNull().default(0),
    adRevenue: real("ad_revenue").notNull().default(0),
    adGstCredit: real("ad_gst_credit").notNull().default(0),
    rawJson: text("raw_json"),
  },
  (table) => [index("idx_ads_account_date").on(table.accountId, table.reportDate)]
);
