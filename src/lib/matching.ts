// Invoice matching and price comparison in plain TypeScript (never AI), so results are repeatable.
import { similarity } from "./linking";
import { baseQuantityPerCase, round } from "./units";

/** A price difference under this percentage counts as ok. */
export const TOLERANCE_PERCENT = 0.5;

export type LineResult = "ok" | "price_diff" | "not_in_pricelist" | "needs_review";

/** A name this close (0 to 1) counts as the same item even when the code is different. */
export const NAME_MATCH_THRESHOLD = 0.85;
/** With a similar code (e.g. 76038 and 76038/S) the name only has to be this close. */
export const SIMILAR_CODE_NAME_THRESHOLD = 0.5;

export type MatchMethod = "code" | "similar_code" | "name";

export type PriceListItem = {
  id: string;
  supplier_code: string;
  description: string;
  pack_size: number;
  pack_unit: string;
  units_in_case: number;
  price_per_case: number | null;
};

export type InvoiceLineInput = {
  supplier_code: string | null;
  description?: string | null;
  /** The user said an earlier name/similar-code match was wrong: only an exact code may match. */
  noFuzzy?: boolean;
  pack_size: number | null;
  pack_unit: string | null;
  units_in_case: number | null;
  price_per_case: number | null;
  /** Handwritten note, crossed-out line and similar: always needs a person to look at it. */
  flagged?: boolean;
};

export type MatchOutcome = {
  result: LineResult;
  matched_supplier_product_id: string | null;
  contract_price: number | null;
  diff_per_base_unit: number | null;
  diff_percent: number | null;
  /** How the line was matched, recorded with the line. */
  match_method: MatchMethod | null;
  /** Name similarity (0 to 1) for matches that were not by exact code. */
  match_score: number | null;
};

export function normalizeCode(code: string | null | undefined): string {
  return (code ?? "").toUpperCase().replace(/[\s\-_./]/g, "");
}

/** 76038 and 76038/S, or the same digits with different letters around them. */
export function similarCodes(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normalizeCode(a);
  const y = normalizeCode(b);
  if (!x || !y || x === y) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length >= 4 && long.startsWith(short) && long.length - short.length <= 2) return true;
  const dx = x.replace(/\D/g, "");
  return dx.length >= 4 && dx === y.replace(/\D/g, "");
}

/** No exact code: look for the same item by similar code plus name, or by name alone. */
function fuzzyCandidates(
  line: InvoiceLineInput,
  items: PriceListItem[],
): { candidates: PriceListItem[]; method: MatchMethod; score: number } | null {
  const name = line.description?.trim();
  if (!name || line.noFuzzy) return null;
  let best: { item: PriceListItem; score: number; similarCode: boolean } | null = null;
  for (const item of items) {
    const score = similarity(name, item.description);
    const similarCode = similarCodes(line.supplier_code, item.supplier_code);
    const qualifies = similarCode ? score >= SIMILAR_CODE_NAME_THRESHOLD : score >= NAME_MATCH_THRESHOLD;
    if (!qualifies) continue;
    if (!best || Number(similarCode) > Number(best.similarCode) || (similarCode === best.similarCode && score > best.score)) {
      best = { item, score, similarCode };
    }
  }
  if (!best) return null;
  const code = normalizeCode(best.item.supplier_code);
  return {
    candidates: items.filter((i) => normalizeCode(i.supplier_code) === code),
    method: best.similarCode ? "similar_code" : "name",
    score: round(best.score, 2),
  };
}

function lineQuantity(line: InvoiceLineInput) {
  if (line.pack_size == null || !line.pack_unit) return null;
  return baseQuantityPerCase(line.pack_size, line.pack_unit, line.units_in_case ?? 1);
}

function samePack(item: PriceListItem, line: InvoiceLineInput): boolean {
  if (line.pack_size == null) return false;
  if (item.units_in_case !== (line.units_in_case ?? 1)) return false;
  const a = baseQuantityPerCase(item.pack_size, item.pack_unit, item.units_in_case);
  const b = lineQuantity(line);
  if (a && b) return a.base === b.base && Math.abs(a.qty - b.qty) < 1e-9;
  return item.pack_size === line.pack_size;
}

/** `items` must be the price list of the invoice's supplier. */
export function matchLine(line: InvoiceLineInput, items: PriceListItem[]): MatchOutcome {
  const code = normalizeCode(line.supplier_code);
  let candidates = code ? items.filter((i) => normalizeCode(i.supplier_code) === code) : [];
  let method: MatchMethod = "code";
  let score: number | null = null;
  if (candidates.length === 0) {
    const fuzzy = fuzzyCandidates(line, items);
    if (fuzzy) ({ candidates, method, score } = fuzzy);
  }
  const first = candidates[0];
  if (!first) {
    return {
      result: line.flagged ? "needs_review" : "not_in_pricelist",
      matched_supplier_product_id: null,
      contract_price: null,
      diff_per_base_unit: null,
      diff_percent: null,
      match_method: null,
      match_score: null,
    };
  }

  const qty = lineQuantity(line);
  let exact = candidates.find((c) => samePack(c, line));
  // Invoice does not print the pack and the code exists once: treat it as that pack.
  if (!exact && line.pack_size == null && candidates.length === 1) exact = first;
  const target =
    exact ??
    candidates.find((c) => {
      const q = baseQuantityPerCase(c.pack_size, c.pack_unit, c.units_in_case);
      return q != null && qty != null && q.base === qty.base;
    }) ??
    first;

  const base: MatchOutcome = {
    result: "needs_review",
    matched_supplier_product_id: target.id,
    contract_price: target.price_per_case,
    diff_per_base_unit: null,
    diff_percent: null,
    match_method: method,
    match_score: score,
  };
  const price = line.price_per_case;
  const contract = target.price_per_case;
  if (price == null || contract == null || contract <= 0) return base;

  const targetQty = baseQuantityPerCase(target.pack_size, target.pack_unit, target.units_in_case);
  let percent: number;
  let perBase: number | null;
  if (exact) {
    percent = ((price - contract) / contract) * 100;
    perBase = targetQty ? (price - contract) / targetQty.qty : null;
  } else {
    // Same code, different pack: compare price per base unit.
    if (!qty || !targetQty || qty.base !== targetQty.base) return base;
    const invoiceUnit = price / qty.qty;
    const contractUnit = contract / targetQty.qty;
    perBase = invoiceUnit - contractUnit;
    percent = (perBase / contractUnit) * 100;
  }

  const withinTolerance = Math.abs(round(percent, 6)) < TOLERANCE_PERCENT;
  return {
    ...base,
    result: line.flagged ? "needs_review" : withinTolerance ? "ok" : "price_diff",
    diff_per_base_unit: perBase == null ? null : round(perBase, 4),
    diff_percent: round(percent, 2),
  };
}

export type OverpaidLine = InvoiceLineInput & {
  result: string | null;
  qty: number | null;
  contract_price: number | null;
  diff_per_base_unit: number | null;
};

/** Money paid above the contract price on one invoice line (0 when cheaper or not a price difference). */
export function overpaidAmount(line: OverpaidLine): number {
  if (line.result !== "price_diff") return 0;
  const cases = line.qty ?? 1;
  const qty = lineQuantity(line);
  let diff = 0;
  if (line.diff_per_base_unit != null && qty) diff = line.diff_per_base_unit * qty.qty * cases;
  else if (line.price_per_case != null && line.contract_price != null)
    diff = (line.price_per_case - line.contract_price) * cases;
  return diff > 0 ? round(diff, 2) : 0;
}
