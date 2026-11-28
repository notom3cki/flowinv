import { describe, expect, it } from "vitest";
import { matchLine, overpaidAmount, type PriceListItem } from "./matching";

const list: PriceListItem[] = [
  { id: "a", description: "Beef Mince", supplier_code: "PF100", pack_size: 10, pack_unit: "kg", units_in_case: 1, price_per_case: 100 },
  { id: "b", description: "Chicken Fillet", supplier_code: "PF200", pack_size: 2.5, pack_unit: "kg", units_in_case: 4, price_per_case: 50 },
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

  it("matches a similar code with the same name and records how (prawns 76038 vs 76038/S)", () => {
    const prawns: PriceListItem[] = [
      { id: "p", supplier_code: "76038/S", description: "16/20 Prawns Raw (P DV) Vannamei", pack_size: 1, pack_unit: "kg", units_in_case: 1, price_per_case: 7.8 },
    ];
    const m = matchLine(
      { supplier_code: "76038", description: "16/20 Prawns Raw (P&DV) Vannamei", pack_size: 1, pack_unit: "kg", units_in_case: 10, price_per_case: 78.5 },
      prawns,
    );
    expect(m.matched_supplier_product_id).toBe("p");
    expect(m.match_method).toBe("similar_code");
    expect(m.match_score).toBe(1);
    // 78.50 / 10 kg = 7.85/kg against 7.80/kg
    expect(m.result).toBe("price_diff");
    expect(m.diff_per_base_unit).toBe(0.05);
    expect(m.diff_percent).toBe(0.64);
  });

  it("matches by name alone when the name is the same and the code is different", () => {
    const m = matchLine({ ...line({ supplier_code: "ZZ1" }), description: "beef mince" }, list);
    expect(m.match_method).toBe("name");
    expect(m.matched_supplier_product_id).toBe("a");
  });

  it("does not match a different product just because the code is similar", () => {
    const m = matchLine({ ...line({ supplier_code: "PF100X" }), description: "Frozen Garden Peas" }, list);
    expect(m.result).toBe("not_in_pricelist");
  });

  it("a match the user rejected is not made again", () => {
    const m = matchLine({ ...line({ supplier_code: "ZZ1" }), description: "beef mince", noFuzzy: true }, list);
    expect(m.result).toBe("not_in_pricelist");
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
