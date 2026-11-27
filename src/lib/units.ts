// Plain-code unit conversion. No AI here, so the same input always gives the same result.

export type BaseUnit = "kg" | "l" | "pcs";

const UNIT_TABLE: Record<string, { base: BaseUnit; factor: number }> = {
  kg: { base: "kg", factor: 1 },
  kgs: { base: "kg", factor: 1 },
  kilo: { base: "kg", factor: 1 },
  g: { base: "kg", factor: 0.001 },
  gr: { base: "kg", factor: 0.001 },
  gm: { base: "kg", factor: 0.001 },
  mg: { base: "kg", factor: 0.000001 },
  l: { base: "l", factor: 1 },
  lt: { base: "l", factor: 1 },
  ltr: { base: "l", factor: 1 },
  litre: { base: "l", factor: 1 },
  liter: { base: "l", factor: 1 },
  cl: { base: "l", factor: 0.01 },
  ml: { base: "l", factor: 0.001 },
  pcs: { base: "pcs", factor: 1 },
  pc: { base: "pcs", factor: 1 },
  ea: { base: "pcs", factor: 1 },
  each: { base: "pcs", factor: 1 },
  unit: { base: "pcs", factor: 1 },
  units: { base: "pcs", factor: 1 },
  pk: { base: "pcs", factor: 1 },
  pack: { base: "pcs", factor: 1 },
};

export const PACK_UNITS = ["kg", "g", "l", "ml", "pcs"] as const;

export function normalizeUnit(unit: string | null | undefined) {
  const key = (unit ?? "").trim().toLowerCase().replace(/\.$/, "");
  return UNIT_TABLE[key] ?? null;
}

/** Total content of one case in the base unit (kg, l or pcs). */
export function baseQuantityPerCase(
  packSize: number,
  packUnit: string,
  unitsInCase: number,
): { qty: number; base: BaseUnit } | null {
  const unit = normalizeUnit(packUnit);
  if (!unit || !(packSize > 0) || !(unitsInCase > 0)) return null;
  return { qty: round(packSize * unit.factor * unitsInCase, 6), base: unit.base };
}

/** price_per_case / (pack_size * units_in_case), in the base unit. For comparison only: never stored as the price. */
export function pricePerBaseUnit(
  pricePerCase: number,
  packSize: number,
  packUnit: string,
  unitsInCase: number,
): number | null {
  const q = baseQuantityPerCase(packSize, packUnit, unitsInCase);
  return q ? pricePerCase / q.qty : null;
}

export type PriceBasis = "case" | "kg" | "l" | "unit" | "unknown";

/** Turns a printed price (per kg, per litre, per unit) into a price per case. Returns null when it cannot be worked out. */
export function casePriceFromBasis(
  price: number,
  basis: PriceBasis,
  packSize: number | null,
  packUnit: string | null,
  unitsInCase: number | null,
): number | null {
  if (basis === "case") return round(price, 2);
  const units = unitsInCase ?? 1;
  if (basis === "unit") return units > 0 ? round(price * units, 2) : null;
  if (basis === "kg" || basis === "l") {
    if (packSize == null || !packUnit) return null;
    const q = baseQuantityPerCase(packSize, packUnit, units);
    if (!q || q.base !== basis) return null;
    return round(price * q.qty, 2);
  }
  return null;
}

/** "2.5 kg x 4", or "10 kg" when the case holds a single pack. */
export function formatPack(packSize: number, packUnit: string, unitsInCase: number): string {
  const size = `${trimNumber(packSize)} ${packUnit}`.trim();
  return unitsInCase > 1 ? `${size} x ${unitsInCase}` : size;
}

export function trimNumber(n: number): string {
  return String(round(n, 4));
}

export function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
}
