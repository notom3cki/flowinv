// Turns what the AI read into editable preview rows. Any conversion to a case price happens here, in plain code.
import type { ImportRow, PriceInput } from "./data";
import type { ExtractedRow } from "./extract.functions";
import { casePriceFromBasis, normalizeUnit, trimNumber } from "./units";

const BASIS_LABEL = { kg: "kg", l: "litre", unit: "unit", unknown: "", case: "" } as const;

export function toImportRow(r: ExtractedRow, key: string): ImportRow {
  let price: number | null = r.price;
  let note = "";
  if (r.price != null && r.price_basis === "unknown") {
    note = "Check that this is the price per case";
  } else if (r.price != null && r.price_basis !== "case") {
    price = casePriceFromBasis(r.price, r.price_basis, r.pack_size, r.pack_unit, r.units_in_case);
    const per = BASIS_LABEL[r.price_basis];
    note =
      price != null
        ? `Printed as ${trimNumber(r.price)} per ${per}, converted to a case price`
        : `Printed price ${trimNumber(r.price)} is per ${per}. Enter the price per case`;
  }
  const unit = (r.pack_unit ?? "").trim().toLowerCase();
  return {
    key,
    code: r.code,
    description: r.description,
    pack_size: r.pack_size == null ? "" : trimNumber(r.pack_size),
    pack_unit: unit,
    units_in_case: r.units_in_case == null ? "1" : String(Math.round(r.units_in_case)),
    price_per_case: price == null ? "" : price.toFixed(2),
    note,
  };
}

/** What still stops a row from being saved, or null when it is ready. */
export function rowProblem(row: ImportRow): string | null {
  if (!row.code.trim()) return "Missing product code";
  if (!row.description.trim()) return "Missing description";
  if (!(Number(row.pack_size) > 0)) return "Missing pack size";
  if (!normalizeUnit(row.pack_unit)) return "Choose the pack unit";
  const units = Number(row.units_in_case);
  if (!(units >= 1) || !Number.isInteger(units)) return "Units in case must be a whole number";
  if (!(Number(row.price_per_case) > 0)) return "Missing price per case";
  return null;
}

export function toPriceInput(row: ImportRow, supplierId: string): PriceInput {
  return {
    supplier_id: supplierId,
    supplier_code: row.code.trim(),
    description: row.description.trim(),
    pack_size: Number(row.pack_size),
    pack_unit: row.pack_unit,
    units_in_case: Number(row.units_in_case),
    price_per_case: Math.round(Number(row.price_per_case) * 100) / 100,
  };
}
