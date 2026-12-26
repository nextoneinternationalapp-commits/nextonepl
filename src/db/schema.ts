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
    uploadType: text("upload_type").notNull(), // orders | payments | ads | ad_orders | cost_sheet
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
    fsn: text("fsn"),
    productTitle: text("product_title"),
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
    index("idx_orders_account_fsn").on(table.accountId, table.fsn),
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

// ==========================================
// AMAZON INDIA ISOLATED TABLES (amz_*)
// ==========================================

export const amzAccounts = sqliteTable(
  "amz_accounts",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    sellerId: text("seller_id"), // Amazon Merchant Token e.g. A2XXXXXXXXXXXX
    marketplaceId: text("marketplace_id").notNull().default("A21TJRUUN4KGV"),
    gstin: text("gstin"),
    extToken: text("ext_token").notNull(),
    lastSyncedAt: integer("last_synced_at", { mode: "timestamp" }),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    index("idx_amz_accounts_seller").on(table.sellerId),
    uniqueIndex("uq_amz_accounts_token").on(table.extToken),
  ]
);

export const amzUploadBatches = sqliteTable(
  "amz_upload_batches",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    uploadType: text("upload_type").notNull(),
    fileName: text("file_name").notNull(),
    fileHash: text("file_hash"),
    rowCount: integer("row_count").notNull().default(0),
    status: text("status").notNull().default("processed"),
    metaJson: text("meta_json"),
    uploadedAt: integer("uploaded_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    index("idx_amz_batches_acc_hash").on(table.accountId, table.fileHash),
  ]
);

export const amzOrders = sqliteTable(
  "amz_orders",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    orderId: text("order_id").notNull(),
    sku: text("sku").notNull(),
    asin: text("asin"),
    orderDate: text("order_date"),
    status: text("status").notNull().default("Shipped"),
    fulfilmentChannel: text("fulfilment_channel").default("FBA"),
    quantity: integer("quantity").notNull().default(1),
    itemPrice: real("item_price").notNull().default(0),
    state: text("state"),
    city: text("city"),
  },
  (table) => [
    index("idx_amz_orders_acc_order_sku").on(table.accountId, table.orderId, table.sku),
  ]
);

export const amzSettlementLines = sqliteTable(
  "amz_settlement_lines",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    settlementId: text("settlement_id").notNull(),
    depositDate: text("deposit_date"),
    postedDate: text("posted_date"),
    transactionType: text("transaction_type"),
    orderId: text("order_id"),
    sku: text("sku"),
    amountType: text("amount_type").notNull(),
    amountDescription: text("amount_description").notNull(),
    bucket: text("bucket").notNull(),
    amount: real("amount").notNull().default(0),
    quantity: integer("quantity").notNull().default(0),
  },
  (table) => [
    index("idx_amz_settle_acc_sid").on(table.accountId, table.settlementId),
  ]
);

export const amzReturns = sqliteTable(
  "amz_returns",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    orderId: text("order_id").notNull(),
    sku: text("sku").notNull(),
    returnDate: text("return_date"),
    quantity: integer("quantity").notNull().default(1),
    reason: text("reason"),
    status: text("status"),
  },
  (table) => [
    index("idx_amz_returns_acc_order_sku").on(table.accountId, table.orderId, table.sku),
  ]
);

export const amzAds = sqliteTable(
  "amz_ads",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    reportDate: text("report_date"),
    campaignName: text("campaign_name"),
    sku: text("sku"),
    impressions: integer("impressions").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    orders: integer("orders").notNull().default(0),
    adSpend: real("ad_spend").notNull().default(0),
    adSales: real("ad_sales").notNull().default(0),
  },
  (table) => [
    index("idx_amz_ads_acc_date_sku").on(table.accountId, table.reportDate, table.sku),
  ]
);

export const amzSkuCosts = sqliteTable("amz_sku_costs", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  sku: text("sku").notNull(),
  asin: text("asin"),
  productName: text("product_name"),
  fulfilmentType: text("fulfilment_type").notNull().default("FBA"),
  productCost: real("product_cost").notNull().default(0),
  packagingCost: real("packaging_cost").notNull().default(0),
  freightIn: real("freight_in").notNull().default(0),
  labourCost: real("labour_cost").notNull().default(0),
  otherCost: real("other_cost").notNull().default(0),
  sellingGstPct: real("selling_gst_pct").notNull().default(18),
  purchaseGstPct: real("purchase_gst_pct").notNull().default(18),
  packagingGstPct: real("packaging_gst_pct").notNull().default(18),
  isCostWithGst: integer("is_cost_with_gst", { mode: "boolean" }).notNull().default(false),
  returnLossPct: real("return_loss_pct").notNull().default(0),
  rtoPackagingLoss: real("rto_packaging_loss").notNull().default(0),
  validFrom: text("valid_from"),
  validTo: text("valid_to"),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const amzInventoryLedger = sqliteTable(
  "amz_inventory_ledger",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    sku: text("sku").notNull(),
    asin: text("asin"),
    fnsku: text("fnsku"),
    availableQty: integer("available_qty").notNull().default(0),
    fcTransferQty: integer("fc_transfer_qty").notNull().default(0),
    fcProcessingQty: integer("fc_processing_qty").notNull().default(0),
    customerDamagedQty: integer("customer_damaged_qty").notNull().default(0),
    warehouseDamagedQty: integer("warehouse_damaged_qty").notNull().default(0),
    unfulfillableQty: integer("unfulfillable_qty").notNull().default(0),
    storageFeeEst: real("storage_fee_est").notNull().default(0),
    reimbursedQty: integer("reimbursed_qty").notNull().default(0),
    reimbursedAmount: real("reimbursed_amount").notNull().default(0),
    sessions: integer("sessions").notNull().default(0),
    buyBoxPct: real("buy_box_pct").notNull().default(0),
    unitSessionPct: real("unit_session_pct").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    index("idx_amz_ledger_acc_sku").on(table.accountId, table.sku),
  ]
);

// ==========================================
// FLIPKART OFFICIAL P&L REPORTS HUB (ISOLATED)
// ==========================================

export const fkOfficialPnlBatches = sqliteTable(
  "fk_official_pnl_batches",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    periodMonth: text("period_month").notNull(), // YYYY-MM
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    generatedOn: text("generated_on"),
    fileName: text("file_name").notNull(),
    fileHash: text("file_hash"),
    skuRowCount: integer("sku_row_count").notNull().default(0),
    orderRowCount: integer("order_row_count").notNull().default(0),
    uploadedAt: integer("uploaded_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [index("idx_offpnl_batch_acc_mo").on(table.accountId, table.periodMonth)]
);

export const fkOfficialPnlSummaries = sqliteTable(
  "fk_official_pnl_summaries",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    batchId: text("batch_id").notNull(),
    periodMonth: text("period_month").notNull(),
    grossSales: real("gross_sales").notNull().default(0),
    grossUnits: integer("gross_units").notNull().default(0),
    returnsAndCancellations: real("returns_and_cancellations").notNull().default(0),
    returnedCancelledUnits: integer("returned_cancelled_units").notNull().default(0),
    rtoAmount: real("rto_amount").notNull().default(0),
    rtoUnits: integer("rto_units").notNull().default(0),
    rvpAmount: real("rvp_amount").notNull().default(0),
    rvpUnits: integer("rvp_units").notNull().default(0),
    cancelledAmount: real("cancelled_amount").notNull().default(0),
    cancelledUnits: integer("cancelled_units").notNull().default(0),
    estimatedNetSales: real("estimated_net_sales").notNull().default(0),
    netUnits: integer("net_units").notNull().default(0),
    sellerFundedDiscount: real("seller_funded_discount").notNull().default(0),
    customerAddons: real("customer_addons").notNull().default(0),
    accountedNetSales: real("accounted_net_sales").notNull().default(0),
    totalExpenses: real("total_expenses").notNull().default(0),
    commissionFee: real("commission_fee").notNull().default(0),
    collectionFee: real("collection_fee").notNull().default(0),
    fixedFee: real("fixed_fee").notNull().default(0),
    pickPackFee: real("pick_pack_fee").notNull().default(0),
    forwardShippingFee: real("forward_shipping_fee").notNull().default(0),
    offerAdjustments: real("offer_adjustments").notNull().default(0),
    reverseShippingFee: real("reverse_shipping_fee").notNull().default(0),
    storageFee: real("storage_fee").notNull().default(0),
    recallFee: real("recall_fee").notNull().default(0),
    customerAddonsRecovery: real("customer_addons_recovery").notNull().default(0),
    otherMpFees: real("other_mp_fees").notNull().default(0),
    adsCost: real("ads_cost").notNull().default(0),
    googleAds: real("google_ads").notNull().default(0),
    vas: real("vas").notNull().default(0),
    taxGst: real("tax_gst").notNull().default(0),
    taxTcs: real("tax_tcs").notNull().default(0),
    taxTds: real("tax_tds").notNull().default(0),
    rewards: real("rewards").notNull().default(0),
    orderSpf: real("order_spf").notNull().default(0),
    nonOrderSpf: real("non_order_spf").notNull().default(0),
    bankSettlementProjected: real("bank_settlement_projected").notNull().default(0),
    itcGstTcs: real("itc_gst_tcs").notNull().default(0),
    itcTds: real("itc_tds").notNull().default(0),
    earningsOnPlatform: real("earnings_on_platform").notNull().default(0),
    alreadyPaid: real("already_paid").notNull().default(0),
    pendingSettlement: real("pending_settlement").notNull().default(0),
  },
  (table) => [index("idx_offpnl_sum_acc_mo").on(table.accountId, table.periodMonth)]
);

export const fkOfficialPnlSkus = sqliteTable(
  "fk_official_pnl_skus",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    batchId: text("batch_id").notNull(),
    periodMonth: text("period_month").notNull(),
    sku: text("sku").notNull(),
    grossUnits: integer("gross_units").notNull().default(0),
    returnedCancelledUnits: integer("returned_cancelled_units").notNull().default(0),
    rtoUnits: integer("rto_units").notNull().default(0),
    rvpUnits: integer("rvp_units").notNull().default(0),
    cancelledUnits: integer("cancelled_units").notNull().default(0),
    netUnits: integer("net_units").notNull().default(0),
    estimatedNetSales: real("estimated_net_sales").notNull().default(0),
    orderItemValue: real("order_item_value").notNull().default(0),
    accountedNetSales: real("accounted_net_sales").notNull().default(0),
    totalExpenses: real("total_expenses").notNull().default(0),
    mpFeesOnly: real("mp_fees_only").notNull().default(0),
    storageFee: real("storage_fee").notNull().default(0),
    recallFee: real("recall_fee").notNull().default(0),
    taxGst: real("tax_gst").notNull().default(0),
    taxTcs: real("tax_tcs").notNull().default(0),
    taxTds: real("tax_tds").notNull().default(0),
    orderSpf: real("order_spf").notNull().default(0),
    nonOrderSpf: real("non_order_spf").notNull().default(0),
    rewards: real("rewards").notNull().default(0),
    bankSettlementProjected: real("bank_settlement_projected").notNull().default(0),
    itcGstTcs: real("itc_gst_tcs").notNull().default(0),
    itcTds: real("itc_tds").notNull().default(0),
    netEarnings: real("net_earnings").notNull().default(0),
    amountSettled: real("amount_settled").notNull().default(0),
    amountPending: real("amount_pending").notNull().default(0),
  },
  (table) => [index("idx_offpnl_sku_acc_mo").on(table.accountId, table.periodMonth, table.sku)]
);

export const fkOfficialPnlOrders = sqliteTable(
  "fk_official_pnl_orders",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    batchId: text("batch_id").notNull(),
    periodMonth: text("period_month").notNull(),
    orderDate: text("order_date").notNull(),
    orderId: text("order_id").notNull(),
    orderItemId: text("order_item_id").notNull(),
    sku: text("sku").notNull(),
    fulfillmentType: text("fulfillment_type"),
    channel: text("channel"),
    paymentMode: text("payment_mode"),
    orderStatus: text("order_status").notNull(),
    grossUnits: integer("gross_units").notNull().default(0),
    rtoUnits: integer("rto_units").notNull().default(0),
    rvpUnits: integer("rvp_units").notNull().default(0),
    cancelledUnits: integer("cancelled_units").notNull().default(0),
    netUnits: integer("net_units").notNull().default(0),
    orderItemValue: real("order_item_value").notNull().default(0),
    fsp: real("fsp").notNull().default(0),
    estimatedNetSales: real("estimated_net_sales").notNull().default(0),
    accountedNetSales: real("accounted_net_sales").notNull().default(0),
    accountedGrossSaleValue: real("accounted_gross_sale_value").notNull().default(0),
    sellerFundedDiscount: real("seller_funded_discount").notNull().default(0),
    customerAddons: real("customer_addons").notNull().default(0),
    totalCustomerDiscount: real("total_customer_discount").notNull().default(0),
    totalExpenses: real("total_expenses").notNull().default(0),
    mpFeesOnly: real("mp_fees_only").notNull().default(0),
    taxGst: real("tax_gst").notNull().default(0),
    taxTcs: real("tax_tcs").notNull().default(0),
    taxTds: real("tax_tds").notNull().default(0),
    spfPayout: real("spf_payout").notNull().default(0),
    rewards: real("rewards").notNull().default(0),
    bankSettlementProjected: real("bank_settlement_projected").notNull().default(0),
    itcGstTcs: real("itc_gst_tcs").notNull().default(0),
    itcTds: real("itc_tds").notNull().default(0),
    netEarnings: real("net_earnings").notNull().default(0),
    amountSettled: real("amount_settled").notNull().default(0),
    amountPending: real("amount_pending").notNull().default(0),
    transactionsJson: text("transactions_json"),
  },
  (table) => [index("idx_offpnl_ord_acc_mo").on(table.accountId, table.periodMonth, table.sku)]
);

// Account-level cash settlements inside Flipkart Settled Transactions (Ads Wallet, Ads GST, Fines, Storage/Recall, Non-Order SPF, VAS, etc.)
export const fkAccountAdjustments = sqliteTable(
  "fk_account_adjustments",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => uploadBatches.id, { onDelete: "cascade" }),
    category: text("category").notNull(), // ads | fines | storage_recall | non_order_spf | mp_fee_rebate | vas | google_ads | tax_recovery | other
    sheetName: text("sheet_name").notNull(),
    neftId: text("neft_id"),
    paymentDate: text("payment_date"), // YYYY-MM-DD
    amount: real("amount").notNull().default(0), // pre-GST signed cash impact
    gstAmount: real("gst_amount").notNull().default(0), // signed GST (eligible for ITC when <= 0)
    totalValue: real("total_value").notNull().default(0), // net NEFT bank impact
    referenceId: text("reference_id"),
    rowType: text("row_type"),
  },
  (table) => [
    index("idx_fk_adj_acc_date").on(table.accountId, table.paymentDate),
    index("idx_fk_adj_batch").on(table.batchId),
  ]
);

// Order-level PLA Ad Attribution rows from Flipkart "Campaign Order Report" (optional upload for Paid vs Organic Order split)
export const fkAdOrders = sqliteTable(
  "fk_ad_orders",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => uploadBatches.id, { onDelete: "cascade" }),
    orderId: text("order_id").notNull(),
    orderItemId: text("order_item_id"),
    campaignId: text("campaign_id"),
    campaignName: text("campaign_name"),
    adGroupName: text("ad_group_name"),
    sku: text("sku"),
    fsn: text("fsn"),
    orderDate: text("order_date"), // YYYY-MM-DD
    attributionType: text("attribution_type"), // Direct | Indirect | Paid
    unitsSold: integer("units_sold").notNull().default(1),
    adRevenue: real("ad_revenue").notNull().default(0),
    adSpend: real("ad_spend").notNull().default(0),
  },
  (table) => [
    index("idx_fk_ad_orders_acc_order").on(table.accountId, table.orderId),
    index("idx_fk_ad_orders_acc_item").on(table.accountId, table.orderItemId),
    index("idx_fk_ad_orders_acc_date").on(table.accountId, table.orderDate),
    index("idx_fk_ad_orders_batch").on(table.batchId),
  ]
);

// Revocable per-account Sync Keys for the Flipkart Manager Chrome Extension (flipkart-extension)
export const fkExtKeys = sqliteTable(
  "fk_ext_keys",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    tokenHash: text("token_hash").notNull(),
    tokenPrefix: text("token_prefix").notNull(),
    scope: text("scope").notNull().default("read_and_submit"), // read_and_submit | read_only
    hideCostSheet: integer("hide_cost_sheet", { mode: "boolean" }).notNull().default(false),
    portalDataApproved: integer("portal_data_approved", { mode: "boolean" }).notNull().default(false),
    lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
    revokedAt: integer("revoked_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_fk_ext_keys_hash").on(table.tokenHash),
    index("idx_fk_ext_keys_account").on(table.accountId),
  ]
);

// Captured Flipkart Seller Hub Earnings Summary submissions (Pending -> Admin Approved / Rejected)
export const fkEarningsSubmissions = sqliteTable(
  "fk_earnings_submissions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    keyId: text("key_id"),
    submittedByLabel: text("submitted_by_label").notNull(),
    periodMonth: text("period_month").notNull(), // YYYY-MM
    status: text("status").notNull().default("pending"), // pending | approved | rejected | superseded
    sourceType: text("source_type").notNull().default("api_capture"), // api_capture | dom_capture | manual
    payloadHash: text("payload_hash").notNull(),
    grossUnits: integer("gross_units").notNull().default(0),
    grossSales: real("gross_sales").notNull().default(0),
    returnsUnits: integer("returns_units").notNull().default(0),
    returnsAndCancellations: real("returns_and_cancellations").notNull().default(0),
    estimatedNetSales: real("estimated_net_sales").notNull().default(0),
    shopsyBuyerFees: real("shopsy_buyer_fees").notNull().default(0),
    sellerFundedDiscount: real("seller_funded_discount").notNull().default(0),
    netUnits: integer("net_units").notNull().default(0),
    netSales: real("net_sales").notNull().default(0),
    feesAndCosts: real("fees_and_costs").notNull().default(0),
    marketplaceFeesJson: text("marketplace_fees_json"),
    serviceFeesJson: text("service_fees_json"),
    taxes: real("taxes").notNull().default(0),
    rewardsAndSpf: real("rewards_and_spf").notNull().default(0),
    bankSettlement: real("bank_settlement").notNull().default(0),
    bankSettlementBadge: real("bank_settlement_badge"),
    inputTaxCredits: real("input_tax_credits").notNull().default(0),
    netEarnings: real("net_earnings").notNull().default(0),
    rawJson: text("raw_json"),
    diffJson: text("diff_json"),
    submittedAt: integer("submitted_at", { mode: "timestamp" }).notNull(),
    reviewedAt: integer("reviewed_at", { mode: "timestamp" }),
    reviewNote: text("review_note"),
  },
  (table) => [
    index("idx_fk_earn_sub_acc_mo").on(table.accountId, table.periodMonth),
    index("idx_fk_earn_sub_acc_status").on(table.accountId, table.status),
  ]
);

// Bound Flipkart Seller Hub identity per Nexton account (Account Safety Lock)
export const fkExtBindings = sqliteTable(
  "fk_ext_bindings",
  {
    accountId: text("account_id")
      .primaryKey()
      .references(() => accounts.id, { onDelete: "cascade" }),
    sellerId: text("seller_id"),
    sellerName: text("seller_name"),
    gstin: text("gstin"),
    boundAt: integer("bound_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  }
);

// Official report files auto-captured by flipkart-extension waiting for Admin Accept/Reject
export const fkReportSubmissions = sqliteTable(
  "fk_report_submissions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    keyId: text("key_id"),
    submittedByLabel: text("submitted_by_label").notNull(),
    fileName: text("file_name").notNull(),
    uploadType: text("upload_type").notNull().default("unknown"), // orders | payments | ads | ad_orders | unknown
    mimeType: text("mime_type"),
    fileSizeBytes: integer("file_size_bytes").notNull().default(0),
    fileHash: text("file_hash").notNull(),
    rowCount: integer("row_count").notNull().default(0),
    dateFrom: text("date_from"),
    dateTo: text("date_to"),
    skuMatchPct: real("sku_match_pct"),
    identityStatus: text("identity_status").notNull().default("unbound"), // matched | warning | mismatch | unbound
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    contentBase64: text("content_base64"),
    metaJson: text("meta_json"),
    reviewNote: text("review_note"),
    submittedAt: integer("submitted_at", { mode: "timestamp" }).notNull(),
    reviewedAt: integer("reviewed_at", { mode: "timestamp" }),
  },
  (table) => [
    index("idx_fk_rep_sub_acc_status").on(table.accountId, table.status),
    index("idx_fk_rep_sub_acc_hash").on(table.accountId, table.fileHash),
  ]
);

// SKU-wise live snapshots captured from Seller Hub Earnings Summary SKU tab
export const fkEarningsSkuSnapshots = sqliteTable(
  "fk_earnings_sku_snapshots",
  {
    id: text("id").primaryKey(),
    submissionId: text("submission_id")
      .notNull()
      .references(() => fkEarningsSubmissions.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    periodMonth: text("period_month").notNull(),
    sku: text("sku").notNull(),
    grossUnits: integer("gross_units").notNull().default(0),
    netUnits: integer("net_units").notNull().default(0),
    netSales: real("net_sales").notNull().default(0),
    bankSettlement: real("bank_settlement").notNull().default(0),
    netEarnings: real("net_earnings").notNull().default(0),
    feesAndCosts: real("fees_and_costs").notNull().default(0),
    adsCost: real("ads_cost").notNull().default(0),
    cogsEstimated: real("cogs_estimated"),
    netProfitEstimated: real("net_profit_estimated"),
  },
  (table) => [
    index("idx_fk_earn_sku_sub").on(table.submissionId),
    index("idx_fk_earn_sku_acc_mo").on(table.accountId, table.periodMonth),
  ]
);
