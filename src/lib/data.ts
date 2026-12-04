// All database reads and writes for the app (browser client; access is limited to signed-in staff by the database).
import { activeAccountId } from "./account-scope";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { decideLink, normalizeName, type ProductCard } from "./linking";
import { matchLine, type PriceListItem } from "./matching";
import { normalizeUnit } from "./units";

export type Supplier = Tables<"suppliers">;
export type SupplierProduct = Tables<"supplier_products">;
export type InvoiceLine = Tables<"invoice_lines">;
export type MatchedItem = Pick<SupplierProduct, "supplier_code" | "description" | "pack_size" | "pack_unit" | "units_in_case">;
export type InvoiceLineWithMatch = InvoiceLine & { matched: MatchedItem | null };
export type Invoice = Tables<"invoices"> & { invoice_lines: InvoiceLineWithMatch[]; suppliers: { name: string } | null };

export type PriceRow = SupplierProduct & {
  supplier_name: string;
  price_per_case: number | null;
  valid_from: string | null;
};

export type PriceInput = {
  id?: string;
  supplier_id: string;
  supplier_code: string;
  description: string;
  pack_size: number;
  pack_unit: string;
  units_in_case: number;
  price_per_case: number;
};

export type LinkQuestion = {
  supplierProductId: string;
  description: string;
  baseUnit: string;
  productId: string;
  productName: string;
};

/** One row of an import preview; kept as text while the user edits. */
export type ImportRow = {
  key: string;
  code: string;
  description: string;
  pack_size: string;
  pack_unit: string;
  units_in_case: string;
  price_per_case: string;
  note: string;
};
export type PriceImport = Omit<Tables<"price_imports">, "rows_json"> & { rows_json: ImportRow[] };

const today = () => new Date().toISOString().slice(0, 10);
const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};
function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export async function listSuppliers(): Promise<Supplier[]> {
  const { data, error } = await supabase.from("suppliers").select("*").eq("created_by", await activeAccountId()).order("name").limit(500);
  fail(error);
  return data ?? [];
}

type PriceEmbed = { price_per_case: number; valid_from: string; valid_to: string | null };
function currentPrice(prices: PriceEmbed[]): PriceEmbed | null {
  const open = prices.filter((p) => p.valid_to == null);
  const pool = open.length ? open : prices;
  return [...pool].sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] ?? null;
}

export const PRICE_PAGE = 300;

export async function listPrices(search: string, supplierId: string): Promise<{ rows: PriceRow[]; total: number }> {
  let q = supabase
    .from("supplier_products")
    .select("*, suppliers(name), contract_prices(price_per_case, valid_from, valid_to)", { count: "exact" }).eq("created_by", await activeAccountId())
    .order("description")
    .range(0, PRICE_PAGE - 1);
  if (supplierId) q = q.eq("supplier_id", supplierId);
  const term = search.replace(/[%,()\\*"]/g, " ").trim();
  if (term) q = q.or(`supplier_code.ilike.%${term}%,description.ilike.%${term}%`);
  const { data, error, count } = await q;
  fail(error);
  const rows = (data ?? []).map(({ suppliers, contract_prices, ...sp }) => {
    const price = currentPrice(contract_prices ?? []);
    return {
      ...sp,
      supplier_name: suppliers?.name ?? "",
      price_per_case: price?.price_per_case ?? null,
      valid_from: price?.valid_from ?? null,
    };
  });
  return { rows, total: count ?? rows.length };
}

/** The whole price list of one supplier, for invoice matching. */
export async function priceListFor(supplierId: string): Promise<PriceListItem[]> {
  const items: PriceListItem[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("supplier_products")
      .select("id, supplier_code, description, pack_size, pack_unit, units_in_case, contract_prices(price_per_case, valid_from, valid_to)")
      .eq("supplier_id", supplierId)
      .order("id")
      .range(from, from + 999);
    fail(error);
    for (const { contract_prices, ...sp } of data ?? []) {
      items.push({ ...sp, price_per_case: currentPrice(contract_prices ?? [])?.price_per_case ?? null });
    }
    if ((data ?? []).length < 1000) break;
  }
  return items;
}

const keyOf = (r: { supplier_id: string; supplier_code: string; pack_size: number; units_in_case: number }) =>
  `${r.supplier_id}|${r.supplier_code}|${Number(r.pack_size)}|${r.units_in_case}`;

/**
 * Saves contract prices (per case). Existing items keep their history: the old price is closed and a new one starts today.
 * Returns questions for items that might belong on an existing shared product card.
 */
export async function savePrices(
  inputs: PriceInput[],
  sourceFile: string | null,
): Promise<{ saved: number; questions: LinkQuestion[] }> {
  const byKey = new Map<string, PriceInput>();
  for (const input of inputs) byKey.set(input.id ?? keyOf(input), input);
  const unique = [...byKey.values()];
  const saved: SupplierProduct[] = [];
  const priceFor = new Map<string, number>();

  for (const input of unique.filter((i) => i.id)) {
    const { id, price_per_case, ...fields } = input;
    const { data, error } = await supabase.from("supplier_products").update(fields).eq("id", id as string).select().single();
    if (error?.code === "23505") throw new Error("This supplier already has that code with the same pack.");
    fail(error);
    if (data) {
      saved.push(data);
      priceFor.set(data.id, price_per_case);
    }
  }
  for (const group of chunk(unique.filter((i) => !i.id), 500)) {
    const { data, error } = await supabase
      .from("supplier_products")
      .upsert(
        group.map(({ price_per_case: _price, id: _id, ...fields }) => fields),
        { onConflict: "supplier_id,supplier_code,pack_size,units_in_case" },
      )
      .select();
    fail(error);
    const prices = new Map(group.map((g) => [keyOf(g), g.price_per_case]));
    for (const sp of data ?? []) {
      saved.push(sp);
      const price = prices.get(keyOf(sp));
      if (price != null) priceFor.set(sp.id, price);
    }
  }

  // Price history: close the current price only when it changed.
  const open = new Map<string, { id: string; price_per_case: number }>();
  for (const ids of chunk(saved.map((s) => s.id), 150)) {
    const { data, error } = await supabase
      .from("contract_prices")
      .select("id, supplier_product_id, price_per_case")
      .in("supplier_product_id", ids)
      .is("valid_to", null);
    fail(error);
    for (const p of data ?? []) open.set(p.supplier_product_id, p);
  }
  const toClose: string[] = [];
  const toInsert: { supplier_product_id: string; price_per_case: number; valid_from: string; source_file: string | null; approved_at: string }[] = [];
  for (const [spId, price] of priceFor) {
    const current = open.get(spId);
    if (current && Number(current.price_per_case) === price) continue;
    if (current) toClose.push(current.id);
    toInsert.push({
      supplier_product_id: spId,
      price_per_case: price,
      valid_from: today(),
      source_file: sourceFile,
      approved_at: new Date().toISOString(),
    });
  }
  for (const ids of chunk(toClose, 150)) {
    fail((await supabase.from("contract_prices").update({ valid_to: today() }).in("id", ids)).error);
  }
  for (const rows of chunk(toInsert, 500)) fail((await supabase.from("contract_prices").insert(rows)).error);

  const questions = await linkToProductCards(saved);
  return { saved: saved.length, questions };
}

const baseUnitOf = (packUnit: string) => normalizeUnit(packUnit)?.base ?? "pcs";

async function allProductCards(): Promise<ProductCard[]> {
  const cards: ProductCard[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase.from("products").select("id, name, base_unit").eq("created_by", await activeAccountId()).order("id").range(from, from + 999);
    fail(error);
    cards.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return cards;
}

/** Puts new items on shared product cards: same name links, clearly new gets its own card, unsure asks the user. */
async function linkToProductCards(items: SupplierProduct[]): Promise<LinkQuestion[]> {
  const unlinked = items.filter((i) => !i.product_id);
  if (unlinked.length === 0) return [];
  const cards = await allProductCards();

  const rejected = new Map<string, Set<string>>();
  for (const ids of chunk(unlinked.map((u) => u.id), 150)) {
    const { data, error } = await supabase
      .from("product_link_decisions")
      .select("supplier_product_id, product_id")
      .in("supplier_product_id", ids)
      .eq("is_same", false);
    fail(error);
    for (const d of data ?? []) {
      const set = rejected.get(d.supplier_product_id) ?? new Set<string>();
      set.add(d.product_id);
      rejected.set(d.supplier_product_id, set);
    }
  }

  const questions: LinkQuestion[] = [];
  const links = new Map<string, string>();
  const fresh = new Map<string, { name: string; base_unit: string; members: SupplierProduct[] }>();
  for (const item of unlinked) {
    const baseUnit = baseUnitOf(item.pack_unit);
    const decision = decideLink(item.description, baseUnit, cards, rejected.get(item.id) ?? new Set());
    if (decision.type === "link") links.set(item.id, decision.productId);
    else if (decision.type === "ask")
      questions.push({
        supplierProductId: item.id,
        description: item.description,
        baseUnit,
        productId: decision.productId,
        productName: decision.productName,
      });
    else {
      const key = `${normalizeName(item.description)}|${baseUnit}`;
      const group = fresh.get(key) ?? { name: item.description, base_unit: baseUnit, members: [] };
      group.members.push(item);
      fresh.set(key, group);
    }
  }

  for (const groups of chunk([...fresh.values()], 500)) {
    const { data, error } = await supabase
      .from("products")
      .insert(groups.map((g) => ({ name: g.name, base_unit: g.base_unit, created_by: g.members[0]?.created_by ?? null })))
      .select("id");
    fail(error);
    groups.forEach((g, i) => {
      const id = data?.[i]?.id;
      if (id) for (const member of g.members) links.set(member.id, id);
    });
  }

  const updates = unlinked.flatMap((item) => {
    const productId = links.get(item.id);
    return productId ? [{ ...item, product_id: productId }] : [];
  });
  for (const rows of chunk(updates, 500)) fail((await supabase.from("supplier_products").upsert(rows)).error);
  return questions;
}

/** Stores the user's answer so the same question is never asked again. */
export async function answerLinkQuestion(q: LinkQuestion, same: boolean): Promise<void> {
  fail(
    (
      await supabase
        .from("product_link_decisions")
        .upsert(
          { supplier_product_id: q.supplierProductId, product_id: q.productId, is_same: same },
          { onConflict: "supplier_product_id,product_id" },
        )
    ).error,
  );
  let productId = q.productId;
  if (!same) {
    const { data, error } = await supabase
      .from("products")
      .insert({ name: q.description, base_unit: q.baseUnit, created_by: await activeAccountId() })
      .select("id")
      .single();
    fail(error);
    productId = data?.id ?? productId;
  }
  fail((await supabase.from("supplier_products").update({ product_id: productId }).eq("id", q.supplierProductId)).error);
}

export async function deletePrice(supplierProductId: string): Promise<void> {
  const used = await supabase
    .from("invoice_lines")
    .select("id", { count: "exact", head: true })
    .eq("matched_supplier_product_id", supplierProductId);
  fail(used.error);
  if ((used.count ?? 0) > 0) throw new Error("This item is used on invoices, so it cannot be deleted.");
  fail((await supabase.from("contract_prices").delete().eq("supplier_product_id", supplierProductId)).error);
  fail((await supabase.from("supplier_products").delete().eq("id", supplierProductId)).error);
}

// ---------- Price list imports ----------

export async function listPendingImports(): Promise<PriceImport[]> {
  const { data, error } = await supabase
    .from("price_imports")
    .select("*")
    .eq("status", "pending").eq("created_by", await activeAccountId())
    .order("created_at", { ascending: false })
    .limit(20);
  fail(error);
  return (data ?? []).map((d) => ({ ...d, rows_json: (d.rows_json ?? []) as unknown as ImportRow[] }));
}

export async function createImport(supplierId: string, filename: string, rows: ImportRow[]): Promise<PriceImport> {
  const { data, error } = await supabase
    .from("price_imports")
    .insert({ supplier_id: supplierId, filename, rows_json: rows })
    .select()
    .single();
  fail(error);
  if (!data) throw new Error("Could not save the import.");
  return { ...data, rows_json: rows };
}

export async function updateImport(
  id: string,
  patch: { status?: "pending" | "approved" | "rejected"; rows_json?: ImportRow[]; supplier_id?: string },
): Promise<void> {
  fail((await supabase.from("price_imports").update(patch).eq("id", id)).error);
}

export async function uploadFile(bucket: "price-lists" | "invoices", path: string, file: Blob): Promise<void> {
  fail((await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || "application/octet-stream" })).error);
}

// ---------- Invoices ----------

export async function listInvoices(): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from("invoices")
    .select("*, suppliers(name), invoice_lines(*, matched:supplier_products(supplier_code, description, pack_size, pack_unit, units_in_case))").eq("created_by", await activeAccountId())
    .order("created_at", { ascending: false })
    .limit(40);
  fail(error);
  return data ?? [];
}

export type NewInvoiceLine = {
  supplier_code: string | null;
  description: string | null;
  pack_size: number | null;
  pack_unit: string | null;
  units_in_case: number | null;
  qty: number | null;
  price_per_case: number | null;
  note: string | null;
};

export async function saveInvoice(
  header: { supplier_id: string; invoice_number: string | null; invoice_date: string | null; customer_name: string | null; image_path: string },
  lines: NewInvoiceLine[],
): Promise<void> {
  const priceList = await priceListFor(header.supplier_id);
  const { data: invoice, error } = await supabase.from("invoices").insert({ ...header, status: "checked" }).select("id").single();
  fail(error);
  if (!invoice) throw new Error("Could not save the invoice.");
  const rows = lines.map((line) => ({
    ...line,
    qty: line.qty == null ? null : Math.round(line.qty),
    units_in_case: line.units_in_case == null ? null : Math.round(line.units_in_case),
    invoice_id: invoice.id,
    ...matchLine({ ...line, flagged: Boolean(line.note) }, priceList),
  }));
  if (rows.length) fail((await supabase.from("invoice_lines").insert(rows)).error);
}

/** Deletes the invoice, its lines and the stored photo. */
export async function deleteInvoice(id: string, imagePath: string | null): Promise<void> {
  fail((await supabase.from("invoices").delete().eq("id", id)).error);
  if (imagePath) await supabase.storage.from("invoices").remove([imagePath]);
}

export async function invoicePhotoUrl(imagePath: string): Promise<string> {
  const { data, error } = await supabase.storage.from("invoices").createSignedUrl(imagePath, 300);
  fail(error);
  if (!data) throw new Error("Could not open the photo.");
  return data.signedUrl;
}

export async function deleteInvoiceLine(id: string): Promise<void> {
  fail((await supabase.from("invoice_lines").delete().eq("id", id)).error);
}

/** The user looked at a flagged line and accepts it: compare it like any other line. */
export async function acceptReviewedLine(line: InvoiceLine, supplierId: string): Promise<void> {
  const rejected = line.match_method === "rejected";
  const outcome = matchLine({ ...line, flagged: false, noFuzzy: rejected }, await priceListFor(supplierId));
  const result = outcome.result === "needs_review" ? "ok" : outcome.result;
  const match_method = outcome.match_method ?? (rejected ? "rejected" : null);
  fail((await supabase.from("invoice_lines").update({ ...outcome, match_method, result, note: null }).eq("id", line.id)).error);
}

/** The user says a name or similar-code match is wrong: the line goes back to "not in price list" and is not matched that way again. */
export async function rejectMatch(lineId: string): Promise<void> {
  fail(
    (
      await supabase
        .from("invoice_lines")
        .update({
          result: "not_in_pricelist",
          matched_supplier_product_id: null,
          contract_price: null,
          diff_per_base_unit: null,
          diff_percent: null,
          match_method: "rejected",
          match_score: null,
        })
        .eq("id", lineId)
    ).error,
  );
}

export type OpenLine = InvoiceLine & {
  invoices: { supplier_id: string | null; invoice_number: string | null; invoice_date: string | null; suppliers: { name: string } | null };
};

/** Invoice lines that are not in the price list and were not added yet. */
export async function listNewProductLines(): Promise<OpenLine[]> {
  const { data, error } = await supabase
    .from("invoice_lines")
    .select("*, invoices!inner(supplier_id, invoice_number, invoice_date, suppliers(name))")
    .eq("result", "not_in_pricelist").eq("invoices.created_by", await activeAccountId())
    .is("matched_supplier_product_id", null)
    .order("description")
    .limit(500);
  fail(error);
  return (data ?? []) as OpenLine[];
}

/** Compares the waiting "not in price list" lines of a supplier with the price list again. */
export async function rematchOpenLines(supplierId: string): Promise<void> {
  const { data, error } = await supabase
    .from("invoice_lines")
    .select("*, invoices!inner(supplier_id)")
    .eq("invoices.supplier_id", supplierId)
    .eq("result", "not_in_pricelist").eq("invoices.created_by", await activeAccountId())
    .is("matched_supplier_product_id", null)
    .limit(1000);
  fail(error);
  if (!data?.length) return;
  const priceList = await priceListFor(supplierId);
  for (const line of data) {
    const outcome = matchLine({ ...line, noFuzzy: line.match_method === "rejected" }, priceList);
    if (outcome.result === "not_in_pricelist") continue;
    fail((await supabase.from("invoice_lines").update(outcome).eq("id", line.id)).error);
  }
}

// ---------- Reports ----------

export type ReportLine = InvoiceLine & {
  invoices: {
    supplier_id: string | null;
    invoice_number: string | null;
    invoice_date: string | null;
    created_at: string | null;
    suppliers: { name: string } | null;
  };
};

export async function listReportLines(): Promise<ReportLine[]> {
  const lines: ReportLine[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("invoice_lines")
      .select("*, invoices!inner(supplier_id, invoice_number, invoice_date, created_at, suppliers(name))").eq("invoices.created_by", await activeAccountId())
      .order("id")
      .range(from, from + 999);
    fail(error);
    lines.push(...((data ?? []) as ReportLine[]));
    if ((data ?? []).length < 1000) break;
  }
  return lines;
}

export type HistoryProduct = { id: string; label: string; pack_size: number; pack_unit: string; units_in_case: number };
export async function listHistoryProducts(): Promise<HistoryProduct[]> {
  const { data, error } = await supabase
    .from("supplier_products")
    .select("id, supplier_code, description, pack_size, pack_unit, units_in_case, suppliers(name)").eq("created_by", await activeAccountId())
    .order("description")
    .limit(1000);
  fail(error);
  return (data ?? []).map((d) => ({
    id: d.id,
    label: `${d.description} (${d.supplier_code}, ${d.suppliers?.name ?? ""})`,
    pack_size: d.pack_size,
    pack_unit: d.pack_unit,
    units_in_case: d.units_in_case,
  }));
}

export async function contractHistory(supplierProductId: string): Promise<{ date: string; price: number }[]> {
  const { data, error } = await supabase
    .from("contract_prices")
    .select("price_per_case, valid_from")
    .eq("supplier_product_id", supplierProductId)
    .order("valid_from")
    .limit(500);
  fail(error);
  return (data ?? []).map((d) => ({ date: d.valid_from, price: d.price_per_case }));
}
