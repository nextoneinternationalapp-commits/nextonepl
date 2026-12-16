export type AmzBucket =
  | "principal"
  | "refund_principal"
  | "referral_fee"
  | "closing_fee"
  | "shipping_fee"
  | "fba_fee"
  | "gst_on_fees"
  | "tcs"
  | "tds"
  | "claim"
  | "storage_fee"
  | "reimbursement"
  | "reserve"
  | "other"
  | "unmapped";

export function mapAmazonFeeBucket(
  transactionType: string | null | undefined,
  amountType: string | null | undefined,
  amountDescription: string | null | undefined
): AmzBucket {
  const tx = (transactionType ?? "").toLowerCase().trim();
  const at = (amountType ?? "").toLowerCase().trim();
  const ad = (amountDescription ?? "").toLowerCase().trim();

  if (at === "itemprice" && ad === "principal") {
    return tx.includes("refund") ? "refund_principal" : "principal";
  }
  if (ad.includes("commission") || ad.includes("referral")) {
    return "referral_fee";
  }
  if (ad.includes("closingfee") || ad.includes("closing fee")) {
    return "closing_fee";
  }
  if (ad.includes("fbaperunit") || ad.includes("fbaweight") || ad.includes("fba")) {
    return "fba_fee";
  }
  if (ad.includes("shipping") || ad.includes("easys") || ad.includes("weighthandling")) {
    return "shipping_fee";
  }
  if (ad.includes("gst") || ad.includes("igst") || ad.includes("cgst") || ad.includes("sgst")) {
    return "gst_on_fees";
  }
  if (ad.includes("tcs")) {
    return "tcs";
  }
  if (ad.includes("tds")) {
    return "tds";
  }
  if (ad.includes("a-to-z") || ad.includes("chargeback") || ad.includes("goodwill")) {
    return "claim";
  }
  if (ad.includes("storage")) {
    return "storage_fee";
  }
  if (ad.includes("reimburs") || ad.includes("reversal")) {
    return "reimbursement";
  }
  if (ad.includes("reserve")) {
    return "reserve";
  }
  if (at === "other-transaction" || ad.includes("subscription") || ad.includes("advertising")) {
    return "other";
  }

  return "unmapped";
}
