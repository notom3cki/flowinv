import { describe, expect, it } from "vitest";
import { groupOpenLines, overchargedProducts, previousMonth, priceHistory, spendingByMonth, totalOverpaid, type ReportInput } from "./reports";

const inv = (date: string, supplier = "s1", name = "Plassey Food") => ({
  supplier_id: supplier,
  invoice_date: date,
  created_at: null,
  suppliers: { name },
});
const line = (over: Partial<ReportInput>): ReportInput => ({
  supplier_code: "76038",
  qty: 1,
  price_per_case: 10,
  contract_price: null,
  diff_per_base_unit: null,
  pack_size: 1,
  pack_unit: "kg",
  units_in_case: 1,
  result: "ok",
  matched_supplier_product_id: null,
  invoices: inv("2026-11-05"),
  ...over,
});

describe("spending by month and supplier", () => {
  it("adds cases × price per case into the month of the invoice, per supplier", () => {
    const s = spendingByMonth([
      line({ qty: 2, price_per_case: 78.5 }),
      line({ qty: 3, price_per_case: 10, invoices: inv("2026-11-20", "s2", "Other") }),
      line({ qty: 1, price_per_case: 40, invoices: inv("2026-10-31") }),
    ]);
    expect(s.months.map((m) => m.month)).toEqual(["2026-10", "2026-11"]);
    expect(s.months[1]?.bySupplier).toEqual({ s1: 157, s2: 30 });
    expect(s.months[1]?.total).toBe(187);
    expect(s.total).toBe(227);
  });

  it("leaves out lines still waiting for review", () => {
    expect(spendingByMonth([line({ result: "needs_review", price_per_case: 99 })]).total).toBe(0);
  });
});

describe("total overpaid", () => {
  it("sums only lines priced above the contract", () => {
    const t = totalOverpaid([
      // 10 kg case at 78.50 against 7.80 per kg: 0.05 per kg × 10 kg × 2 cases = 1.00
      line({ result: "price_diff", qty: 2, price_per_case: 78.5, contract_price: 7.8, diff_per_base_unit: 0.05, pack_size: 10 }),
      line({ result: "price_diff", qty: 5, price_per_case: 9, contract_price: 10, diff_per_base_unit: -1 }),
      line({ result: "ok", price_per_case: 10.01, contract_price: 10 }),
    ]);
    expect(t).toEqual({ amount: 1, lines: 1 });
  });
});

describe("price history", () => {
  it("carries the contract price forward and converts a paid price to the price-list pack", () => {
    const points = priceHistory(
      { pack_size: 1, pack_unit: "kg", units_in_case: 1 },
      [
        { date: "2026-10-01", price: 7.5 },
        { date: "2026-11-10", price: 7.8 },
      ],
      [line({ pack_size: 10, price_per_case: 78.5, invoices: inv("2026-11-20") })],
      "2026-11-29",
    );
    expect(points).toEqual([
      { date: "2026-10-01", contract: 7.5, paid: null },
      { date: "2026-11-10", contract: 7.8, paid: null },
      { date: "2026-11-20", contract: 7.8, paid: 7.85 },
      { date: "2026-11-29", contract: 7.8, paid: null },
    ]);
  });

  it("uses the first contract price for invoices dated before the price list was entered", () => {
    const points = priceHistory(
      { pack_size: 1, pack_unit: "kg", units_in_case: 1 },
      [{ date: "2026-11-28", price: 7.8 }],
      [line({ pack_size: 10, price_per_case: 78.5, invoices: inv("2026-11-24") })],
      "2026-11-29",
    );
    expect(points[0]).toEqual({ date: "2026-11-24", contract: 7.8, paid: 7.85 });
  });
});

describe("new products list", () => {
  it("lists the same missing item once, newest invoice first", () => {
    const open = (id: string, date: string, number: string, code = "A1") => ({
      id,
      supplier_code: code,
      description: "Cod",
      pack_size: 5,
      pack_unit: "kg",
      units_in_case: 1,
      price_per_case: 50,
      invoices: { ...inv(date), invoice_number: number },
    });
    const groups = groupOpenLines([open("1", "2026-11-01", "100"), open("2", "2026-11-09", "101"), open("3", "2026-11-03", "102", "B2")]);
    expect(groups.map((g) => [g.latest.id, g.invoiceCount])).toEqual([
      ["2", 2],
      ["3", 1],
    ]);
  });
});

describe("overcharged products in the previous calendar month", () => {
  const over = (id: string, date: string, invoiceId: string, product = "p1") => ({
    ...line({ result: "price_diff", qty: 2, price_per_case: 78.5, contract_price: 7.8, diff_per_base_unit: 0.05, pack_size: 10 }),
    id,
    invoice_id: invoiceId,
    description: "Prawns",
    matched_supplier_product_id: product,
    invoices: { ...inv(date), invoice_number: invoiceId },
  });

  it("covers the whole calendar month before today", () => {
    expect(previousMonth("2026-11-30")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(previousMonth("2027-01-15")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(previousMonth("2027-03-31")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
  });

  it("lists each overcharged product with its invoices, and leaves out other months and cheaper lines", () => {
    const cheaper = { ...over("4", "2026-11-20", "D"), diff_per_base_unit: -0.05, price_per_case: 77.5 };
    const { from, to } = previousMonth("2026-12-03");
    const list = overchargedProducts(
      [over("1", "2026-11-05", "A"), over("2", "2026-11-24", "B"), over("3", "2026-10-31", "C"), over("5", "2026-12-01", "E"), cheaper],
      from,
      to,
    );
    expect(list).toHaveLength(1);
    expect(list[0]?.overpaid).toBe(2);
    expect(list[0]?.invoices.map((i) => [i.invoiceId, i.date, i.overpaid])).toEqual([
      ["B", "2026-11-24", 1],
      ["A", "2026-11-05", 1],
    ]);
  });
});
