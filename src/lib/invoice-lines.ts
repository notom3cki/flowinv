// Turns what the AI read from an invoice into lines ready for matching. Conversion to a case price is plain code.
import type { NewInvoiceLine } from "./data";
import type { ExtractedInvoiceLine } from "./extract.functions";
import { casePriceFromBasis } from "./units";

export function toInvoiceLine(l: ExtractedInvoiceLine): NewInvoiceLine {
  const price =
    l.price == null
      ? null
      : l.price_basis === "unknown"
        ? l.price
        : casePriceFromBasis(l.price, l.price_basis, l.pack_size, l.pack_unit, l.units_in_case);
  return {
    supplier_code: l.code || null,
    description: l.description || null,
    pack_size: l.pack_size,
    pack_unit: l.pack_unit ? l.pack_unit.toLowerCase() : null,
    units_in_case: l.units_in_case,
    qty: l.qty,
    price_per_case: price,
    note: l.note,
  };
}
