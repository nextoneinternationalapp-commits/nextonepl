export interface CostSheetShortcutItem {
  id?: string;
  sku: string;
  productName: string;
  productCost: number;
  packagingCost: number;
  sellingGstPct: number;
  purchaseGstPct: number;
  packagingGstPct: number;
  isCostWithGst: boolean;
  returnLossPct: number;
  rtoPackagingLoss: number;
  actualWeightGrams: number;
}

/**
 * Strips common marketplace/MOQ sibling prefixes and suffixes so
 * e.g. "MOQ_CEO - 10w30 (1L)_Shopsy" matches "CEO - 10w30 (1L)".
 */
export function normalizeSiblingBase(sku: string): string {
  return sku
    .toLowerCase()
    .replace(/^moq[_\-\s]+/i, "")
    .replace(/^shopsy[_\-\s]+/i, "")
    .replace(/[_\-\s]+shopsy$/i, "")
    .replace(/[_\-\s]+moq$/i, "")
    .replace(/[_\-\s]+fba$/i, "")
    .replace(/[_\-\s]+bf$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function autoMatchSiblings<T extends CostSheetShortcutItem>(
  items: T[]
): { nextItems: T[]; matchedCount: number } {
  const baseMap = new Map<string, T>();
  for (const item of items) {
    if (item.productCost > 0) {
      const key = normalizeSiblingBase(item.sku);
      if (!baseMap.has(key)) baseMap.set(key, item);
    }
  }

  let matchedCount = 0;
  const nextItems = items.map((item) => {
    if (item.productCost > 0) return item;
    const match = baseMap.get(normalizeSiblingBase(item.sku));
    if (!match) return item;
    matchedCount += 1;
    return {
      ...item,
      productName: item.productName || match.productName,
      productCost: match.productCost,
      packagingCost: match.packagingCost,
      sellingGstPct: match.sellingGstPct,
      purchaseGstPct: match.purchaseGstPct,
      packagingGstPct: match.packagingGstPct,
      isCostWithGst: match.isCostWithGst,
      actualWeightGrams: match.actualWeightGrams,
    };
  });

  return { nextItems, matchedCount };
}

export interface VolumeSuggestion {
  targetSku: string;
  baseSku: string;
  baseLabel: string;
  targetLabel: string;
  suggestedCost: number;
  suggestedPackaging: number;
  suggestedWeight: number;
  sellingGstPct: number;
  purchaseGstPct: number;
}

function extractSizeOrPack(sku: string): {
  familyKey: string;
  factor: number;
  label: string;
  kind: "vol" | "pack";
} | null {
  // Volume: e.g. 500ml, 800 ml, 1L, 5L, 2.5L
  const volMatch = sku.match(/(\d+(?:\.\d+)?)\s*(ml|l|ltr|litre|liters|kg|g|gm)\b/i);
  if (volMatch) {
    const val = parseFloat(volMatch[1]);
    const unit = volMatch[2].toLowerCase();
    let factor = val;
    if (unit === "ml" || unit === "g" || unit === "gm") factor = val / 1000;
    const familyKey = normalizeSiblingBase(sku.replace(volMatch[0], " "))
      .replace(/[()\[\]\-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return { familyKey, factor, label: volMatch[0].trim(), kind: "vol" };
  }

  // Pack-size: e.g. Pack 3, Pack of 2, P3, 2x
  const packMatch = sku.match(/(?:pack(?:\s*of)?\s*[-_:]?\s*(\d+)|[-_\s]p(\d+)\b|\b(\d+)x\b)/i);
  if (packMatch) {
    const count = parseInt(packMatch[1] || packMatch[2] || packMatch[3], 10);
    if (count > 0) {
      const familyKey = normalizeSiblingBase(sku.replace(packMatch[0], " "))
        .replace(/[()\[\]\-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return { familyKey, factor: count, label: `Pack ${count}`, kind: "pack" };
    }
  }
  return null;
}

export function detectVolumeSuggestions<T extends CostSheetShortcutItem>(
  items: T[]
): VolumeSuggestion[] {
  const familyCosted = new Map<
    string,
    { item: T; factor: number; label: string; kind: "vol" | "pack" }
  >();

  for (const item of items) {
    if (item.productCost <= 0) continue;
    const parsed = extractSizeOrPack(item.sku);
    if (!parsed || !parsed.familyKey) continue;
    const key = `${parsed.kind}:${parsed.familyKey}`;
    // Prefer smaller base unit (e.g., 1L or Pack 1) if multiple exist
    const existing = familyCosted.get(key);
    if (!existing || parsed.factor < existing.factor) {
      familyCosted.set(key, {
        item,
        factor: parsed.factor,
        label: parsed.label,
        kind: parsed.kind,
      });
    }
  }

  const suggestions: VolumeSuggestion[] = [];
  for (const item of items) {
    if (item.productCost > 0) continue;
    const parsed = extractSizeOrPack(item.sku);
    if (!parsed || !parsed.familyKey) continue;
    const base = familyCosted.get(`${parsed.kind}:${parsed.familyKey}`);
    if (!base || base.factor <= 0) continue;
    const ratio = parsed.factor / base.factor;
    if (ratio <= 0) continue;

    suggestions.push({
      targetSku: item.sku,
      baseSku: base.item.sku,
      baseLabel: base.label,
      targetLabel: parsed.label,
      suggestedCost: Math.round(base.item.productCost * ratio),
      suggestedPackaging: Math.round(
        base.item.packagingCost * Math.min(2.5, Math.max(1, ratio * 0.6))
      ),
      suggestedWeight: Math.round(base.item.actualWeightGrams * ratio),
      sellingGstPct: base.item.sellingGstPct,
      purchaseGstPct: base.item.purchaseGstPct,
    });
  }
  return suggestions;
}

export interface PastedCostRow {
  sku: string;
  productCost: number;
  packagingCost?: number;
  sellingGstPct?: number;
  purchaseGstPct?: number;
  actualWeightGrams?: number;
}

export function parseExcelPasteText(text: string): PastedCostRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: PastedCostRow[] = [];
  for (const line of lines) {
    const cols = line.includes("\t") ? line.split("\t") : line.split(",");
    if (cols.length < 2) continue;
    const sku = cols[0].trim();
    if (!sku || /^sku$/i.test(sku)) continue;
    const cost = parseFloat(cols[1].replace(/[₹,\s]/g, ""));
    if (Number.isNaN(cost)) continue;

    const row: PastedCostRow = { sku, productCost: cost };
    if (cols[2] !== undefined && cols[2].trim() !== "") {
      const pkg = parseFloat(cols[2].replace(/[₹,\s]/g, ""));
      if (!Number.isNaN(pkg)) row.packagingCost = pkg;
    }
    if (cols[3] !== undefined && cols[3].trim() !== "") {
      const sgst = parseFloat(cols[3].replace(/[%\s]/g, ""));
      if (!Number.isNaN(sgst)) row.sellingGstPct = sgst;
    }
    if (cols[4] !== undefined && cols[4].trim() !== "") {
      const pgst = parseFloat(cols[4].replace(/[%\s]/g, ""));
      if (!Number.isNaN(pgst)) row.purchaseGstPct = pgst;
    }
    if (cols[5] !== undefined && cols[5].trim() !== "") {
      const wt = parseFloat(cols[5].replace(/[g,\s]/gi, ""));
      if (!Number.isNaN(wt)) row.actualWeightGrams = wt;
    }
    rows.push(row);
  }
  return rows;
}
