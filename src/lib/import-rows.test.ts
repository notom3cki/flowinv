import { describe, expect, it } from "vitest";
import { rowProblem, toImportRow } from "./import-rows";

const base = { code: "PF1", description: "Chicken fillet", pack_size: 2.5, pack_unit: "KG", units_in_case: 4 };

describe("price list import rows", () => {
  it("keeps a printed case price as it is", () => {
    const row = toImportRow({ ...base, price: 42.5, price_basis: "case" }, "k");
    expect(row.price_per_case).toBe("42.50");
    expect(row.note).toBe("");
  });

  it("stores a per-kg price as a price per case, never per kg", () => {
    // 2.5 kg x 4 = 10 kg at 5.00/kg -> 50.00 per case
    const row = toImportRow({ ...base, price: 5, price_basis: "kg" }, "k");
    expect(row.price_per_case).toBe("50.00");
    expect(rowProblem(row)).toBeNull();
  });

  it("a per-kg price without a pack size cannot be saved until the case price is entered", () => {
    const row = toImportRow({ ...base, pack_size: null, price: 5, price_basis: "kg" }, "k");
    expect(row.price_per_case).toBe("");
    expect(rowProblem(row)).not.toBeNull();
  });
});
