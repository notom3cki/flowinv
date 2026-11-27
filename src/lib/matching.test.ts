import { describe, expect, it } from "vitest";
import { matchLine, overpaidAmount, type PriceListItem } from "./matching";

const list: PriceListItem[] = [
  { id: "a", supplier_code: "PF100", pack_size: 10, pack_unit: "kg", units_in_case: 1, price_per_case: 100 },
  { id: "b", supplier_code: "PF200", pack_size: 2.5, pack_unit: "kg", units_in_case: 4, price_per_case: 50 },
];
const line = (over: Partial<Parameters<typeof matchLine>[0]>) => ({
  supplier_code: "PF100",
  pack_size: 10,
  pack_unit: "kg",
  units_in_case: 1,
  price_per_case: 100,
  ...over,
});

describe("invoice matching", () => {
  it("a difference under 0.5% counts as ok", () => {
    expect(matchLine(line({ price_per_case: 100.4 }), list).result).toBe("ok");
  });

  it("a difference of 0.5% or more is a price difference", () => {
    const m = matchLine(line({ price_per_case: 100.5 }), list);
    expect(m.result).toBe("price_diff");
    expect(m.diff_percent).toBe(0.5);
    expect(m.contract_price).toBe(100);
  });

  it("a code that is not in the price list is not_in_pricelist", () => {
    const m = matchLine(line({ supplier_code: "XX999" }), list);
    expect(m.result).toBe("not_in_pricelist");
    expect(m.matched_supplier_product_id).toBeNull();
  });

  it("same code with a different pack is compared per base unit", () => {
    // contract: 2.5 kg x 4 = 10 kg for 50 -> 5.00/kg. invoice: 1 kg for 5.20 -> 5.20/kg
    const m = matchLine(
      { supplier_code: "PF200", pack_size: 1, pack_unit: "kg", units_in_case: 1, price_per_case: 5.2 },
      list,
    );
    expect(m.result).toBe("price_diff");
    expect(m.diff_per_base_unit).toBe(0.2);
    expect(m.diff_percent).toBe(4);
  });

  it("lines with handwritten notes always need review", () => {
    expect(matchLine(line({ flagged: true }), list).result).toBe("needs_review");
  });

  it("overpaid is the difference times the cases bought", () => {
    const m = matchLine(line({ price_per_case: 102 }), list);
    expect(overpaidAmount({ ...line({ price_per_case: 102 }), ...m, qty: 3 })).toBe(6);
    const cheaper = matchLine(line({ price_per_case: 90 }), list);
    expect(overpaidAmount({ ...line({ price_per_case: 90 }), ...cheaper, qty: 3 })).toBe(0);
  });
});
