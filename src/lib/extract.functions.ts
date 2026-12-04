import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PriceBasis } from "./units";

export type ExtractedRow = {
  code: string;
  description: string;
  pack_size: number | null;
  pack_unit: string | null;
  units_in_case: number | null;
  /** The printed price, exactly as on the page. Conversion to a case price happens in plain code. */
  price: number | null;
  price_basis: PriceBasis;
};
export type ExtractedInvoiceLine = ExtractedRow & { qty: number | null; note: string | null };
export type ExtractedInvoice = {
  invoice_number: string | null;
  invoice_date: string | null;
  customer_name: string | null;
  lines: ExtractedInvoiceLine[];
};

const BASES = ["case", "kg", "l", "unit", "unknown"] as const;
const nullable = (type: string) => ({ type: [type, "null"] });
const rowProperties = {
  code: { type: "string", description: "Supplier product code exactly as printed" },
  description: { type: "string" },
  pack_size: { ...nullable("number"), description: "Size of ONE unit inside the case, e.g. 2.5 for '4 x 2.5kg'" },
  pack_unit: { ...nullable("string"), description: "kg, g, l, ml or pcs" },
  units_in_case: { ...nullable("number"), description: "How many units in one case, e.g. 4 for '4 x 2.5kg'; 1 for a single pack" },
  price: { ...nullable("number"), description: "The printed price as a plain number, no currency sign" },
  price_basis: { type: "string", enum: BASES, description: "What the printed price is for" },
};
const rowRequired = ["code", "description", "pack_size", "pack_unit", "units_in_case", "price", "price_basis"];

const RULES = `Copy values exactly as printed. Never calculate, convert or guess a number.
- pack_size is the size of ONE unit inside the case and pack_unit its unit (kg, g, l, ml, pcs). units_in_case is how many of those units are in one case. Example: "4 x 2.5kg" -> pack_size 2.5, pack_unit "kg", units_in_case 4. "10kg" -> pack_size 10, pack_unit "kg", units_in_case 1. "24 x 330ml" -> 330, "ml", 24. Items sold by count: pack_size 1, pack_unit "pcs", units_in_case = the count.
- price is the printed price. price_basis says what it is for: "case" (per case, box, pack or each item as sold), "kg", "l", "unit" (per single unit inside a case) or "unknown". If both a case price and a per-kg price are printed, return the case price.
- Use null for anything that is not printed. Use a dot as the decimal separator.`;

const PRICELIST_SYSTEM = `You read supplier price lists for a food business and return every product line.
${RULES}
- Skip page headers, category titles, totals and notes. Return each product line once, in document order.`;

const INVOICE_SYSTEM = `You read supplier invoices for a food business. The image may be a crooked phone photo with handwritten notes.
Return the invoice number, the invoice date as YYYY-MM-DD, the customer name (who the invoice is billed to) and every product line.
${RULES}
- qty is the number of cases delivered/invoiced on the line.
- note: if a line is crossed out, corrected by hand, or has a handwritten remark next to it (for example "not ordered", "wrong item returned", "short"), put a short description of that in note. Otherwise note is null. Still return the printed values of such lines.
- Skip totals, VAT summaries and delivery charges.`;

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.replace(",", ".").replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : v == null ? null : String(v));

function toRow(raw: unknown): ExtractedRow | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const description = str(r["description"]) ?? "";
  const code = str(r["code"]) ?? "";
  if (!description && !code) return null;
  const basis = BASES.find((b) => b === r["price_basis"]) ?? "unknown";
  return {
    code,
    description,
    pack_size: num(r["pack_size"]),
    pack_unit: str(r["pack_unit"]),
    units_in_case: num(r["units_in_case"]),
    price: num(r["price"]),
    price_basis: basis,
  };
}

const MAX_CONTENT = 14_000_000;

/** Reads one part of a price list (a few PDF pages, or a block of spreadsheet rows as text). */
export const extractPricelist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ kind: z.enum(["pdf", "text"]), content: z.string().min(1).max(MAX_CONTENT) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ rows: ExtractedRow[] }> => {
    const allowed = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "staff" });
    if (allowed.data !== true) throw new Error("No account access");
    const { callClaudeTool } = await import("./claude.server");
    const out = await callClaudeTool({
      system: PRICELIST_SYSTEM,
      content:
        data.kind === "pdf"
          ? [
              { type: "document", source: { type: "base64", media_type: "application/pdf", data: data.content } },
              { type: "text", text: "Extract every product line from these price list pages." },
            ]
          : [
              {
                type: "text",
                text: `These are rows from a supplier's spreadsheet price list, cells separated by " | ". The first lines are the sheet's header rows.\n\n${data.content}`,
              },
            ],
      tool: {
        name: "save_price_rows",
        description: "Save the product lines found in the price list.",
        input_schema: {
          type: "object",
          properties: {
            rows: { type: "array", items: { type: "object", properties: rowProperties, required: rowRequired } },
          },
          required: ["rows"],
        },
      },
    });
    const rows = Array.isArray((out as { rows?: unknown })?.rows) ? (out as { rows: unknown[] }).rows : [];
    return { rows: rows.map(toRow).filter((r): r is ExtractedRow => r !== null) };
  });

/** Reads one invoice photo or PDF. */
export const extractInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
        content: z.string().min(1).max(MAX_CONTENT),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ExtractedInvoice> => {
    const allowed = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "staff" });
    if (allowed.data !== true) throw new Error("No account access");
    const { callClaudeTool } = await import("./claude.server");
    const out = (await callClaudeTool({
      system: INVOICE_SYSTEM,
      content: [
        data.mediaType === "application/pdf"
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: data.content } }
          : { type: "image", source: { type: "base64", media_type: data.mediaType, data: data.content } },
        { type: "text", text: "Extract this invoice." },
      ],
      tool: {
        name: "save_invoice",
        description: "Save the invoice header and its product lines.",
        input_schema: {
          type: "object",
          properties: {
            invoice_number: nullable("string"),
            invoice_date: { ...nullable("string"), description: "YYYY-MM-DD" },
            customer_name: nullable("string"),
            lines: {
              type: "array",
              items: {
                type: "object",
                properties: { ...rowProperties, qty: nullable("number"), note: nullable("string") },
                required: [...rowRequired, "qty", "note"],
              },
            },
          },
          required: ["invoice_number", "invoice_date", "customer_name", "lines"],
        },
      },
    })) as Record<string, unknown> | null;

    const rawLines = Array.isArray(out?.["lines"]) ? (out["lines"] as unknown[]) : [];
    const date = str(out?.["invoice_date"]);
    return {
      invoice_number: str(out?.["invoice_number"]),
      invoice_date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
      customer_name: str(out?.["customer_name"]),
      lines: rawLines.flatMap((raw) => {
        const row = toRow(raw);
        if (!row) return [];
        const r = raw as Record<string, unknown>;
        return [{ ...row, qty: num(r["qty"]), note: str(r["note"]) }];
      }),
    };
  });
