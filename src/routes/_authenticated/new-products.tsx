import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SelectField } from "@/components/form-bits";
import { LinkQuestions } from "@/components/link-questions";
import { PriceFormDialog } from "@/components/price-form-dialog";
import { Button } from "@/components/ui/button";
import { listNewProductLines, listSuppliers, rematchOpenLines, type LinkQuestion, type OpenLine } from "@/lib/data";
import { eur, shortDate } from "@/lib/format";
import { groupOpenLines } from "@/lib/reports";
import { formatPack } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/new-products")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "New products — InvFlow" },
      { name: "description", content: "Invoice items that are not in the price list yet, ready to be added with a confirmed price." },
      { property: "og:title", content: "New products — InvFlow" },
      { property: "og:description", content: "Invoice items that are not in the price list yet, ready to be added with a confirmed price." },
    ],
  }),
  component: NewProductsPage,
});

function NewProductsPage() {
  const queryClient = useQueryClient();
  const suppliers = useQuery({ queryKey: ["suppliers"], queryFn: listSuppliers });
  const open = useQuery({ queryKey: ["new-products"], queryFn: listNewProductLines });
  const [supplierId, setSupplierId] = useState("");
  const [adding, setAdding] = useState<OpenLine | null>(null);
  const [questions, setQuestions] = useState<LinkQuestion[]>([]);

  const groups = useMemo(
    () => groupOpenLines((open.data ?? []).filter((l) => !supplierId || l.invoices.supplier_id === supplierId)),
    [open.data, supplierId],
  );
  const refresh = () => {
    for (const key of ["new-products", "invoices", "report-lines", "prices", "history-products"]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">New products</h1>
        <p className="text-muted-foreground">Items found on invoices that are not in the price list yet.</p>
      </div>

      {(suppliers.data?.length ?? 0) > 1 && (
        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground md:max-w-xs">
          Supplier
          <SelectField value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">All suppliers</option>
            {(suppliers.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
        </label>
      )}

      {open.isError && <p className="text-destructive">Could not load the list.</p>}
      {open.isSuccess && groups.length === 0 && (
        <p className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          Nothing waiting. Every invoice item is in the price list.
        </p>
      )}

      {groups.length > 0 && (
        <>
          <p className="text-sm font-semibold text-warning">
            {groups.length} item{groups.length === 1 ? "" : "s"} waiting
          </p>
          <ul className="flex flex-col gap-3">
            {groups.map(({ key, latest, invoiceCount }) => {
              const pack =
                latest.pack_size != null && latest.pack_unit ? formatPack(latest.pack_size, latest.pack_unit, latest.units_in_case ?? 1) : null;
              const inv = latest.invoices;
              return (
                <li key={key} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
                  <div className="grid grid-cols-[1fr_auto] gap-x-3">
                    <span className="font-semibold text-foreground">{latest.description ?? "No description"}</span>
                    <span className="tabular text-right font-semibold">{eur(latest.price_per_case)}</span>
                    <span className="text-sm text-muted-foreground">{[latest.supplier_code, pack].filter(Boolean).join(" · ") || "No code"}</span>
                    <span className="text-right text-sm text-muted-foreground">per case</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {[inv.suppliers?.name, inv.invoice_number ? `Invoice ${inv.invoice_number}` : "Invoice without number", shortDate(inv.invoice_date)]
                      .filter(Boolean)
                      .join(" · ")}
                    {invoiceCount > 1 && ` · on ${invoiceCount} invoices`}
                  </p>
                  <Button size="touch" onClick={() => setAdding(latest)}>
                    Add to price list
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {adding && (
        <PriceFormDialog
          title="Add to price list"
          description="Check the pack and confirm the price per case before saving."
          suppliers={suppliers.data ?? []}
          initial={{
            supplier_id: adding.invoices.supplier_id,
            supplier_code: adding.supplier_code,
            description: adding.description,
            pack_size: adding.pack_size,
            pack_unit: adding.pack_unit,
            units_in_case: adding.units_in_case,
            price_per_case: adding.price_per_case,
          }}
          sourceFile={adding.invoices.invoice_number ? `Invoice ${adding.invoices.invoice_number}` : "Invoice"}
          onClose={() => setAdding(null)}
          onSaved={(asked, savedSupplierId) => {
            setAdding(null);
            setQuestions(asked);
            void rematchOpenLines(savedSupplierId)
              .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not re-check invoices"))
              .then(refresh);
          }}
        />
      )}
      {questions.length > 0 && <LinkQuestions questions={questions} onDone={() => setQuestions([])} />}
    </div>
  );
}
