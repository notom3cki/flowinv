import { describe, expect, it } from "vitest";
import { baseQuantityPerCase, casePriceFromBasis, formatPack, pricePerBaseUnit } from "./units";

describe("unit conversion", () => {
  it("a 10 kg case and a 1 kg case compare per kg", () => {
    expect(pricePerBaseUnit(50, 10, "kg", 1)).toBe(5);
    expect(pricePerBaseUnit(5, 1, "kg", 1)).toBe(5);
  });

  it("price per base unit is price_per_case / (pack_size * units_in_case)", () => {
    expect(pricePerBaseUnit(40, 2.5, "kg", 4)).toBe(4);
  });

  it("grams are converted to kg", () => {
    expect(baseQuantityPerCase(500, "g", 12)).toEqual({ qty: 6, base: "kg" });
  });

  it("a printed per-kg price becomes a price per case", () => {
    expect(casePriceFromBasis(5, "kg", 10, "kg", 1)).toBe(50);
    expect(casePriceFromBasis(5, "kg", null, null, 1)).toBeNull();
  });

  it("shows the pack as '2.5 kg x 4'", () => {
    expect(formatPack(2.5, "kg", 4)).toBe("2.5 kg x 4");
  });
});
