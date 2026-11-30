// Plain-code sums behind the Reports and New products tabs. No AI here, so the numbers are repeatable.
import { overpaidAmount } from "./matching";
import { baseQuantityPerCase, pricePerBaseUnit, round } from "./units";

type InvoiceRef = {
  supplier_id: string | null;
  invoice_date: string | null;
  created_at?: string | null;
  suppliers: { name: string } | null;
};

export type ReportInput = {
  supplier_code: string | null;
  qty: number | null;
  price_per_case: number | null;
  contract_price: number | null;
  diff_per_base_unit: number | null;
  pack_size: number | null;
  pack_unit: string | null;
  units_in_case: number | null;
  result: string | null;
  matched_supplier_product_id: string | null;
  invoices: InvoiceRef;
};

const dayOf = (inv: InvoiceRef) => (inv.invoice_date ?? inv.created_at ?? "").slice(0, 10);

export type Spending = {
  suppliers: { id: string; name: string }[];
  /** One entry per month, oldest first; `bySupplier` is keyed by supplier id. */
  months: { month: string; total: number; bySupplier: Record<string, number> }[];
  total: number;
};

/** Money spent per month and supplier: cases × price per case. Lines still waiting for review are left out. */
export function spendingByMonth(lines: ReportInput[]): Spending {
  const suppliers = new Map<string, string>();
  const months = new Map<string, Record<string, number>>();
  for (const line of lines) {
    if (line.result === "needs_review" || line.price_per_case == null) continue;
    const month = dayOf(line.invoices).slice(0, 7);
    if (!month) continue;
    const id = line.invoices.supplier_id ?? "none";
    suppliers.set(id, line.invoices.suppliers?.name ?? "No supplier");
    const row = months.get(month) ?? {};
    row[id] = (row[id] ?? 0) + (line.qty ?? 1) * line.price_per_case;
    months.set(month, row);
  }
  const out = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, raw]) => {
      const bySupplier = Object.fromEntries(Object.entries(raw).map(([id, v]) => [id, round(v, 2)]));
      return { month, bySupplier, total: round(Object.values(bySupplier).reduce((s, v) => s + v, 0), 2) };
    });
  return {
    suppliers: [...suppliers.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    months: out,
    total: round(out.reduce((s, m) => s + m.total, 0), 2),
  };
}

/** Everything paid above the contract price, over all price-difference lines. */
export function totalOverpaid(lines: ReportInput[]): { amount: number; lines: number } {
  let amount = 0;
  let count = 0;
  for (const line of lines) {
    const over = overpaidAmount(line);
    if (over > 0) {
      amount += over;
      count++;
    }
  }
  return { amount: round(amount, 2), lines: count };
}

export type Pack = { pack_size: number; pack_unit: string; units_in_case: number };
export type HistoryPoint = { date: string; contract: number | null; paid: number | null };

/**
 * Price of one price-list item over time, per case of the price-list pack.
 * `contract` is the contract price valid on that day; `paid` is what invoices charged that day
 * (converted to the same pack when the invoice case was a different size).
 */
export function priceHistory(
  pack: Pack,
  contract: { date: string; price: number }[],
  lines: ReportInput[],
  today: string,
): HistoryPoint[] {
  const contractQty = baseQuantityPerCase(pack.pack_size, pack.pack_unit, pack.units_in_case);
  const paid = new Map<string, number[]>();
  for (const line of lines) {
    if (line.price_per_case == null || line.result === "needs_review") continue;
    const date = dayOf(line.invoices);
    if (!date) continue;
    let price = line.price_per_case;
    if (contractQty && line.pack_size != null && line.pack_unit) {
      const lineQty = baseQuantityPerCase(line.pack_size, line.pack_unit, line.units_in_case ?? 1);
      const perBase = pricePerBaseUnit(line.price_per_case, line.pack_size, line.pack_unit, line.units_in_case ?? 1);
      if (lineQty && perBase != null && lineQty.base === contractQty.base) price = perBase * contractQty.qty;
    }
    paid.set(date, [...(paid.get(date) ?? []), price]);
  }
  const steps = [...contract].sort((a, b) => a.date.localeCompare(b.date));
  const dates = new Set<string>([...steps.map((s) => s.date), ...paid.keys()]);
  if (steps.length) dates.add(today);
  return [...dates].sort().map((date) => {
    // An invoice dated before the price list was entered is still compared with the first contract price.
    const valid = steps.filter((s) => s.date <= date).at(-1) ?? steps[0];
    const prices = paid.get(date);
    return {
      date,
      contract: valid ? valid.price : null,
      paid: prices ? round(prices.reduce((s, v) => s + v, 0) / prices.length, 2) : null,
    };
  });
}

export type OpenInput = {
  id: string;
  supplier_code: string | null;
  description: string | null;
  pack_size: number | null;
  pack_unit: string | null;
  units_in_case: number | null;
  price_per_case: number | null;
  invoices: InvoiceRef & { invoice_number: string | null };
};

export type OpenGroup<T extends OpenInput> = { key: string; latest: T; lines: T[]; invoiceCount: number };

/** The same missing item on several invoices is listed once, with the most recent line first. */
export function groupOpenLines<T extends OpenInput>(lines: T[]): OpenGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const line of lines) {
    const name = line.supplier_code?.trim() ? line.supplier_code.trim().toLowerCase() : `name:${(line.description ?? "").trim().toLowerCase()}`;
    const key = [line.invoices.supplier_id ?? "", name, line.pack_size ?? "", (line.pack_unit ?? "").toLowerCase(), line.units_in_case ?? ""].join("|");
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups.entries()]
    .map(([key, group]) => {
      const sorted = [...group].sort((a, b) => dayOf(b.invoices).localeCompare(dayOf(a.invoices)));
      return { key, lines: sorted, latest: sorted[0] as T, invoiceCount: new Set(sorted.map((l) => `${l.invoices.invoice_number}|${dayOf(l.invoices)}`)).size };
    })
    .sort((a, b) => dayOf(b.latest.invoices).localeCompare(dayOf(a.latest.invoices)));
}

export type OverchargeInput = ReportInput & {
  id: string;
  invoice_id: string;
  description: string | null;
  invoices: InvoiceRef & { invoice_number: string | null };
};

export type OverchargedProduct = {
  key: string;
  description: string;
  supplier: string;
  overpaid: number;
  /** One entry per overcharged invoice line, newest first. */
  invoices: { lineId: string; invoiceId: string; invoiceNumber: string | null; date: string; overpaid: number; percent: number | null }[];
};

/** First and last day of the calendar month before `today` (all yyyy-mm-dd), e.g. all of October when today is in November. */
export function previousMonth(today: string): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  const first = new Date(Date.UTC(y ?? 0, (m ?? 1) - 2, 1));
  const last = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
}

/** Products charged above the contract price on invoices dated from `from` to `to`, biggest overpayment first. */
export function overchargedProducts(lines: (OverchargeInput & { diff_percent?: number | null })[], from: string, to: string): OverchargedProduct[] {
  const products = new Map<string, OverchargedProduct>();
  for (const line of lines) {
    const overpaid = overpaidAmount(line);
    const date = dayOf(line.invoices);
    if (overpaid <= 0 || !date || date < from || date > to) continue;
    const key = line.matched_supplier_product_id ?? `line:${line.supplier_code ?? line.description ?? line.id}`;
    const product = products.get(key) ?? {
      key,
      description: line.description ?? line.supplier_code ?? "No description",
      supplier: line.invoices.suppliers?.name ?? "",
      overpaid: 0,
      invoices: [],
    };
    product.overpaid = round(product.overpaid + overpaid, 2);
    product.invoices.push({
      lineId: line.id,
      invoiceId: line.invoice_id,
      invoiceNumber: line.invoices.invoice_number,
      date,
      overpaid,
      percent: line.diff_percent ?? null,
    });
    products.set(key, product);
  }
  return [...products.values()]
    .map((p) => ({ ...p, invoices: p.invoices.sort((a, b) => b.date.localeCompare(a.date)) }))
    .sort((a, b) => b.overpaid - a.overpaid);
}
