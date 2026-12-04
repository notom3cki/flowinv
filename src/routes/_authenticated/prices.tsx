import { activeAccountId } from "@/lib/account-scope";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SelectField, TextField } from "@/components/form-bits";
import { ImportPreview } from "@/components/import-preview";
import { LinkQuestions } from "@/components/link-questions";
import { PriceFormDialog, type PriceFormInitial } from "@/components/price-form-dialog";
import { Button } from "@/components/ui/button";
import {
  createImport,
  listPendingImports,
  listPrices,
  listSuppliers,
  PRICE_PAGE,
  uploadFile,
  type LinkQuestion,
  type PriceImport,
} from "@/lib/data";
import { extractPricelist } from "@/lib/extract.functions";
import { runLimited, safeFileName, splitPdf, splitSpreadsheet } from "@/lib/files";
import { shortDate } from "@/lib/format";
import { toImportRow } from "@/lib/import-rows";
import { eur } from "@/lib/format";
import { formatPack } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/prices")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Price list — InvFlow" },
      { name: "description", content: "Contract prices per case for every supplier." },
      { property: "og:title", content: "Price list — InvFlow" },
      { property: "og:description", content: "Contract prices per case for every supplier." },
    ],
  }),
  component: PricesPage,
});

function PricesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [form, setForm] = useState<PriceFormInitial | null>(null);
  const [questions, setQuestions] = useState<LinkQuestion[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setTerm(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const suppliers = useQuery({ queryKey: ["suppliers"], queryFn: listSuppliers });
  const prices = useQuery({
    queryKey: ["prices", term, supplierId],
    queryFn: () => listPrices(term, supplierId),
    placeholderData: keepPreviousData,
  });
  const pending = useQuery({ queryKey: ["pending-imports"], queryFn: listPendingImports });
  const extract = useServerFn(extractPricelist);
  const fileInput = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [activeImport, setActiveImport] = useState<PriceImport | null>(null);

  async function readFile(file: File) {
    const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
    if (!isPdf && !/\.xlsx$/i.test(file.name)) return void toast.error("Choose an Excel (.xlsx) or PDF file.");
    const supplier = supplierId || suppliers.data?.[0]?.id;
    if (!supplier) return void toast.error("Add a supplier first.");
    try {
      setReading("Uploading the file…");
      await uploadFile("price-lists", `${await activeAccountId()}/${crypto.randomUUID()}-${safeFileName(file.name)}`, file);
      const parts = isPdf ? await splitPdf(file) : await splitSpreadsheet(file);
      if (parts.length === 0) throw new Error("This file looks empty.");
      setReading(`Reading part 1 of ${parts.length}…`);
      const results = await runLimited(
        parts,
        3,
        (part) => extract({ data: part }),
        (done) => setReading(`Reading part ${Math.min(done + 1, parts.length)} of ${parts.length}…`),
      );
      const found = results.flatMap((r) => r.rows).map((r) => toImportRow(r, crypto.randomUUID()));
      if (found.length === 0) throw new Error("No product lines were found in this file.");
      setActiveImport(await createImport(supplier, file.name, found));
      void queryClient.invalidateQueries({ queryKey: ["pending-imports"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read this file.");
    } finally {
      setReading(null);
    }
  }

  const uploadButton = (className: string, size: "xl" | "touch") => (
    <Button variant="outline" size={size} className={className} disabled={reading !== null} onClick={() => fileInput.current?.click()}>
      <FileUp /> Upload price list
    </Button>
  );
  const rows = prices.data?.rows ?? [];
  const total = prices.data?.total ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Price list</h1>
        <div className="hidden gap-2 md:flex">
          {uploadButton("", "touch")}
          <Button size="touch" onClick={() => setForm({ supplier_id: supplierId || null })}>
            <Plus /> Add price
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void readFile(file);
          }}
        />
      </div>

      {reading && (
        <p role="status" className="flex items-center gap-3 rounded-2xl bg-secondary p-4 font-medium text-secondary-foreground">
          <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          {reading} This can take a minute.
        </p>
      )}
      {(pending.data ?? []).map((imp) => (
        <div key={imp.id} className="flex items-center justify-between gap-3 rounded-2xl bg-warning-soft p-3 pl-4">
          <p className="min-w-0 text-sm">
            <span className="block truncate font-semibold text-foreground">{imp.filename}</span>
            <span className="text-muted-foreground">
              {imp.rows_json.length} rows waiting for approval · {shortDate(imp.created_at)}
            </span>
          </p>
          <Button size="touch" onClick={() => setActiveImport(imp)}>
            Review
          </Button>
        </div>
      ))}

      <div className="grid gap-3 md:grid-cols-[1fr_16rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <TextField
            type="search"
            placeholder="Search code or description"
            aria-label="Search price list"
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <SelectField aria-label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          <option value="">All suppliers</option>
          {(suppliers.data ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        <div className="hidden grid-cols-[10rem_7rem_1fr_9rem_8rem] gap-3 border-b border-border bg-muted px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid">
          <span>Supplier</span>
          <span>Code</span>
          <span>Description</span>
          <span>Pack</span>
          <span className="text-right">Price per case</span>
        </div>
        {prices.isError && <p className="p-6 text-destructive">Could not load the price list.</p>}
        {prices.isSuccess && rows.length === 0 && (
          <p className="p-8 text-center text-muted-foreground">
            {term ? "Nothing matches your search." : "No prices yet. Tap “Add price” to enter the first one."}
          </p>
        )}
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => setForm(row)}
                className="block w-full px-4 py-3 text-left transition-colors hover:bg-accent/60"
              >
                <span className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 md:hidden">
                  <span className="font-semibold text-foreground">{row.description}</span>
                  <span className="tabular text-right font-semibold text-foreground">{eur(row.price_per_case)}</span>
                  <span className="text-sm text-muted-foreground">
                    {row.supplier_code} · {row.supplier_name}
                  </span>
                  <span className="text-right text-sm text-muted-foreground">
                    {formatPack(row.pack_size, row.pack_unit, row.units_in_case)}
                  </span>
                </span>
                <span className="hidden grid-cols-[10rem_7rem_1fr_9rem_8rem] items-center gap-3 md:grid">
                  <span className="truncate text-sm text-muted-foreground">{row.supplier_name}</span>
                  <span className="tabular text-sm">{row.supplier_code}</span>
                  <span className="font-medium">{row.description}</span>
                  <span className="text-sm text-muted-foreground">{formatPack(row.pack_size, row.pack_unit, row.units_in_case)}</span>
                  <span className="tabular text-right font-semibold">{eur(row.price_per_case)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {total > PRICE_PAGE && (
        <p className="text-center text-sm text-muted-foreground">
          Showing the first {PRICE_PAGE} of {total}. Search to narrow it down.
        </p>
      )}

      <div className="above-tabs fixed inset-x-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="grid grid-cols-2 gap-3">
          {uploadButton("px-3", "xl")}
          <Button size="xl" className="px-3" onClick={() => setForm({ supplier_id: supplierId || null })}>
            <Plus /> Add price
          </Button>
        </div>
      </div>

      {form && (
        <PriceFormDialog
          title={form.id ? "Edit price" : "Add price"}
          suppliers={suppliers.data ?? []}
          initial={form}
          onClose={() => setForm(null)}
          onSaved={(asked) => {
            setForm(null);
            setQuestions(asked);
            void queryClient.invalidateQueries({ queryKey: ["prices"] });
          }}
        />
      )}
      {activeImport && (
        <ImportPreview
          key={activeImport.id}
          imp={activeImport}
          suppliers={suppliers.data ?? []}
          onClose={() => {
            setActiveImport(null);
            void queryClient.invalidateQueries({ queryKey: ["pending-imports"] });
          }}
          onApproved={(asked, saved) => {
            setActiveImport(null);
            setQuestions(asked);
            toast.success(`${saved} contract price${saved === 1 ? "" : "s"} saved`);
            void queryClient.invalidateQueries({ queryKey: ["pending-imports"] });
            void queryClient.invalidateQueries({ queryKey: ["prices"] });
          }}
        />
      )}
      {questions.length > 0 && <LinkQuestions questions={questions} onDone={() => setQuestions([])} />}
    </div>
  );
}
