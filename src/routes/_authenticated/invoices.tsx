import { activeAccountId } from "@/lib/account-scope";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ChevronDown, FolderOpen, RefreshCw, Image as ImageIcon, Star, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { SelectField } from "@/components/form-bits";
import { LinkQuestions } from "@/components/link-questions";
import { PriceFormDialog } from "@/components/price-form-dialog";
import { Button } from "@/components/ui/button";
import {
  acceptReviewedLine,
  deleteInvoice,
  deleteInvoiceLine,
  invoicePhotoUrl,
  rejectMatch,
  listInvoices,
  listSuppliers,
  rematchOpenLines,
  saveInvoice,
  uploadFile,
  type Invoice,
  type InvoiceLine,
  type InvoiceLineWithMatch,
  type LinkQuestion,
} from "@/lib/data";
import { extractInvoice } from "@/lib/extract.functions";
import { fileToBase64, photoToJpegBase64, safeFileName } from "@/lib/files";
import { eur, shortDate } from "@/lib/format";
import { toInvoiceLine } from "@/lib/invoice-lines";
import { overpaidAmount } from "@/lib/matching";
import { formatPack, normalizeUnit } from "@/lib/units";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/invoices")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Invoices — InvFlow" },
      { name: "description", content: "Photograph supplier invoices and check every line against the contract price." },
      { property: "og:title", content: "Invoices — InvFlow" },
      { property: "og:description", content: "Photograph supplier invoices and check every line against the contract price." },
    ],
  }),
  // ?invoice=<id> opens that invoice (used by the links on Reports).
  validateSearch: (search: Record<string, unknown>): { invoice?: string } =>
    typeof search["invoice"] === "string" ? { invoice: search["invoice"] } : {},
  component: InvoicesPage,
});

const packOf = (l: InvoiceLine) =>
  l.pack_size != null && l.pack_unit ? formatPack(l.pack_size, l.pack_unit, l.units_in_case ?? 1) : null;

const signed = (n: number, format: (v: number) => string) => `${n > 0 ? "+" : "−"}${format(Math.abs(n))}`;

function LineShell({ line, children }: { line: InvoiceLine; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="grid grid-cols-[1fr_auto] gap-x-3">
        <span className="font-semibold text-foreground">{line.description ?? "No description"}</span>
        <span className="tabular text-right font-semibold">{eur(line.price_per_case)}</span>
        <span className="text-sm text-muted-foreground">
          {[line.supplier_code, packOf(line)].filter(Boolean).join(" · ") || "No code"}
        </span>
        <span className="text-right text-sm text-muted-foreground">{line.qty != null ? `${line.qty} case${line.qty === 1 ? "" : "s"}` : ""}</span>
      </div>
      {children}
    </li>
  );
}

/** For lines matched by name or similar code: shows what they were matched to, and lets the user say it is wrong. */
function MatchInfo({ line, busy, onReject }: { line: InvoiceLineWithMatch; busy: boolean; onReject: () => void }) {
  if (line.match_method !== "similar_code" && line.match_method !== "name") return null;
  const m = line.matched;
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-muted p-3 text-sm">
      <p className="text-foreground">
        <span className="font-semibold">{line.match_method === "name" ? "Matched by name" : "Matched by similar code and name"}</span>
        {line.match_score != null && ` (${Math.round(line.match_score * 100)}% name match)`}
        {m && (
          <span className="block text-muted-foreground">
            Price list: {m.supplier_code} · {m.description} · {formatPack(m.pack_size, m.pack_unit, m.units_in_case)}
          </span>
        )}
      </p>
      <Button variant="outline" size="sm" className="self-start" disabled={busy} onClick={onReject}>
        Not the same item
      </Button>
    </div>
  );
}

function Section({ title, tone, aside, children }: { title: string; tone: string; aside?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className={cn("flex items-center justify-between px-4 py-2 text-sm font-semibold", tone)}>
        {title}
        {aside && <span className="tabular">{aside}</span>}
      </h3>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

function InvoiceCard(props: {
  invoice: Invoice;
  defaultOpen: boolean;
  focused: boolean;
  onAdd: (line: InvoiceLine, invoice: Invoice) => void;
  onChanged: () => void;
}) {
  const { invoice } = props;
  const [open, setOpen] = useState(props.defaultOpen || props.focused);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!props.focused) return;
    setOpen(true);
    card.current?.scrollIntoView({ block: "start" });
  }, [props.focused]);
  const lines = invoice.invoice_lines;
  const diffs = lines.filter((l) => l.result === "price_diff");
  const missing = lines.filter((l) => l.result === "not_in_pricelist" && !l.matched_supplier_product_id);
  const review = lines.filter((l) => l.result === "needs_review");
  const ok = lines.filter((l) => l.result === "ok").length;
  const okByName = lines.filter((l) => l.result === "ok" && (l.match_method === "name" || l.match_method === "similar_code"));
  const overpaid = diffs.reduce((sum, l) => sum + overpaidAmount(l), 0);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      props.onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const chips = [
    diffs.length ? { text: `${diffs.length} price difference${diffs.length === 1 ? "" : "s"}`, tone: "bg-danger-soft text-destructive" } : null,
    missing.length ? { text: `${missing.length} not in price list`, tone: "bg-warning-soft text-warning" } : null,
    review.length ? { text: `${review.length} to review`, tone: "bg-muted text-foreground" } : null,
    ok ? { text: `${ok} ok`, tone: "bg-success-soft text-success" } : null,
  ].filter((c) => c !== null);

  return (
    <article
      ref={card}
      className={cn("scroll-mt-20 overflow-hidden rounded-2xl border border-border bg-card shadow-soft", props.focused && "ring-2 ring-ring")}
    >
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-lg font-semibold text-foreground">
            {overpaid > 0 && <Star className="size-5 shrink-0 fill-warning text-warning" aria-label="Overcharged" />}
            {invoice.invoice_number ? `Invoice ${invoice.invoice_number}` : "Invoice without number"}
          </span>
          <span className="block text-sm text-muted-foreground">
            {[invoice.suppliers?.name, shortDate(invoice.invoice_date ?? invoice.created_at), invoice.customer_name].filter(Boolean).join(" · ")}
          </span>
          <span className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <span key={c.text} className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", c.tone)}>
                {c.text}
              </span>
            ))}
            {lines.length === 0 && <span className="text-sm text-muted-foreground">No lines were found</span>}
          </span>
        </span>
        <ChevronDown className={cn("mt-1 size-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="border-t border-border">
          {diffs.length > 0 && (
            <Section
              title="Price differences"
              tone="bg-danger-soft text-destructive"
              {...(overpaid > 0 ? { aside: `Overpaid ${eur(overpaid)}` } : {})}
            >
              {diffs.map((l) => {
                const higher = (l.diff_percent ?? 0) > 0;
                const base = l.pack_unit ? normalizeUnit(l.pack_unit)?.base : null;
                const caseDiff = l.price_per_case != null && l.contract_price != null ? l.price_per_case - l.contract_price : null;
                return (
                  <LineShell key={l.id} line={l}>
                    <MatchInfo line={l} busy={busy} onReject={() => run(() => rejectMatch(l.id))} />
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                      <span className="text-muted-foreground">
                        Contract price {eur(l.contract_price)} per case
                        {l.matched && ` of ${formatPack(l.matched.pack_size, l.matched.pack_unit, l.matched.units_in_case)}`}
                      </span>
                      <span className={cn("tabular font-semibold", higher ? "text-destructive" : "text-success")}>
                        {l.diff_per_base_unit != null && base
                          ? `${signed(l.diff_per_base_unit, eur)} per ${base}`
                          : caseDiff != null
                            ? `${signed(caseDiff, eur)} per case`
                            : ""}
                        {l.diff_percent != null && ` (${signed(l.diff_percent, (v) => `${v}%`)})`}
                      </span>
                    </p>
                  </LineShell>
                );
              })}
            </Section>
          )}

          {missing.length > 0 && (
            <Section title="Not in price list" tone="bg-warning-soft text-warning">
              {missing.map((l) => (
                <LineShell key={l.id} line={l}>
                  <Button variant="outline" size="touch" disabled={busy} onClick={() => props.onAdd(l, invoice)}>
                    Add to price list
                  </Button>
                </LineShell>
              ))}
            </Section>
          )}

          {review.length > 0 && (
            <Section title="Needs review" tone="bg-muted text-foreground">
              {review.map((l) => (
                <LineShell key={l.id} line={l}>
                  <MatchInfo line={l} busy={busy} onReject={() => run(() => rejectMatch(l.id))} />
                  <p className="text-sm text-muted-foreground">
                    {l.note ? `Note on the invoice: ${l.note}` : "The price or pack could not be compared automatically."}
                    {l.contract_price != null && ` Contract price ${eur(l.contract_price)} per case.`}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="touch" disabled={busy} onClick={() => run(() => deleteInvoiceLine(l.id))}>
                      Remove line
                    </Button>
                    <Button
                      size="touch"
                      disabled={busy || !invoice.supplier_id}
                      onClick={() => run(() => acceptReviewedLine(l, invoice.supplier_id as string))}
                    >
                      Line is correct
                    </Button>
                  </div>
                </LineShell>
              ))}
            </Section>
          )}

          {ok > 0 && (
            <p className="bg-success-soft px-4 py-2 text-sm font-semibold text-success">
              {ok} line{ok === 1 ? " matches" : "s match"} the contract price
            </p>
          )}

          {okByName.length > 0 && (
            <ul className="divide-y divide-border">
              {okByName.map((l) => (
                <LineShell key={l.id} line={l}>
                  <MatchInfo line={l} busy={busy} onReject={() => run(() => rejectMatch(l.id))} />
                </LineShell>
              ))}
            </ul>
          )}

          {missing.length > 0 && invoice.supplier_id && (
            <div className="border-t border-border px-2 py-2">
              <Button variant="ghost" size="touch" disabled={busy} onClick={() => run(() => rematchOpenLines(invoice.supplier_id as string))}>
                <RefreshCw /> Check against price list again
              </Button>
            </div>
          )}

          <div className="flex justify-between gap-2 border-t border-border px-2 py-2">
            {invoice.image_path ? (
              <Button
                variant="ghost"
                size="touch"
                onClick={() => run(async () => void window.open(await invoicePhotoUrl(invoice.image_path as string), "_blank", "noopener"))}
              >
                <ImageIcon /> View photo
              </Button>
            ) : (
              <span />
            )}
            <Button
              variant="ghost"
              size="touch"
              className="text-destructive"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Delete this invoice and its photo?")) void run(() => deleteInvoice(invoice.id, invoice.image_path));
              }}
            >
              <Trash2 /> Delete
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

function InvoicesPage() {
  const queryClient = useQueryClient();
  const suppliers = useQuery({ queryKey: ["suppliers"], queryFn: listSuppliers });
  const invoices = useQuery({ queryKey: ["invoices"], queryFn: listInvoices });
  const extract = useServerFn(extractInvoice);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [supplierChoice, setSupplierChoice] = useState("");
  const [reading, setReading] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ line: InvoiceLine; invoice: Invoice } | null>(null);
  const [questions, setQuestions] = useState<LinkQuestion[]>([]);
  const supplierId = supplierChoice || suppliers.data?.[0]?.id || "";
  const focus = Route.useSearch().invoice;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["invoices"] });
    void queryClient.invalidateQueries({ queryKey: ["new-products"] });
    void queryClient.invalidateQueries({ queryKey: ["report-lines"] });
  };

  async function addFiles(files: File[]) {
    if (!supplierId) return void toast.error("Choose a supplier first.");
    let done = 0;
    for (const [i, file] of files.entries()) {
      setReading(`Reading invoice ${i + 1} of ${files.length}…`);
      try {
        const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
        if (!isPdf && !file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
          throw new Error(`${file.name} is not a photo or PDF.`);
        }
        const path = `${await activeAccountId()}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
        await uploadFile("invoices", path, file);
        const read = await extract({
          data: isPdf
            ? { mediaType: "application/pdf", content: await fileToBase64(file) }
            : { mediaType: "image/jpeg", content: await photoToJpegBase64(file) },
        });
        await saveInvoice(
          {
            supplier_id: supplierId,
            invoice_number: read.invoice_number,
            invoice_date: read.invoice_date,
            customer_name: read.customer_name,
            image_path: path,
          },
          read.lines.map(toInvoiceLine),
        );
        done++;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Could not read ${file.name}`);
      }
    }
    setReading(null);
    if (done > 0) toast.success(`${done} invoice${done === 1 ? "" : "s"} checked`);
    refresh();
  }

  const addButtons = (size: "xl" | "touch") => (
    <>
      <Button variant="outline" size={size} className="px-3" disabled={reading !== null} onClick={() => fileInput.current?.click()}>
        <FolderOpen /> From files
      </Button>
      <Button size={size} className="px-3" disabled={reading !== null} onClick={() => cameraInput.current?.click()}>
        <Camera /> Take photo
      </Button>
    </>
  );
  const onPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (files.length) void addFiles(files);
  };
  const list = invoices.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Invoices</h1>
        <div className="hidden gap-2 md:flex">{addButtons("touch")}</div>
      </div>
      {/* Phone storage, gallery or computer files: photos and PDFs, several at once. */}
      <input ref={fileInput} type="file" accept="image/*,application/pdf,.pdf" multiple className="hidden" onChange={onPicked} />
      {/* Opens the camera directly. */}
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPicked} />

      <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground md:max-w-xs">
        Supplier of the next invoice
        <SelectField value={supplierId} onChange={(e) => setSupplierChoice(e.target.value)}>
          {(suppliers.data ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
      </label>

      {reading && (
        <p role="status" className="flex items-center gap-3 rounded-2xl bg-secondary p-4 font-medium text-secondary-foreground">
          <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          {reading} This can take a minute.
        </p>
      )}
      {invoices.isError && <p className="text-destructive">Could not load the invoices.</p>}
      {invoices.isSuccess && list.length === 0 && !reading && (
        <p className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          No invoices yet. Take a photo of an invoice, or pick photos or PDFs from your files, and every line is checked against your price list.
        </p>
      )}
      {focus && invoices.isSuccess && !list.some((inv) => inv.id === focus) && (
        <p className="rounded-2xl bg-muted p-4 text-muted-foreground">That invoice is no longer in the list.</p>
      )}
      {list.map((invoice, i) => (
        <InvoiceCard key={invoice.id} invoice={invoice} defaultOpen={i === 0 && !focus} focused={invoice.id === focus} onAdd={(line, inv) => setAdding({ line, invoice: inv })} onChanged={refresh} />
      ))}

      <div className="above-tabs fixed inset-x-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="grid grid-cols-2 gap-3">{addButtons("xl")}</div>
      </div>

      {adding && (
        <PriceFormDialog
          title="Add to price list"
          description="Check the pack and confirm the price per case before saving."
          suppliers={suppliers.data ?? []}
          initial={{
            supplier_id: adding.invoice.supplier_id,
            supplier_code: adding.line.supplier_code,
            description: adding.line.description,
            pack_size: adding.line.pack_size,
            pack_unit: adding.line.pack_unit,
            units_in_case: adding.line.units_in_case,
            price_per_case: adding.line.price_per_case,
          }}
          sourceFile={adding.invoice.invoice_number ? `Invoice ${adding.invoice.invoice_number}` : "Invoice"}
          onClose={() => setAdding(null)}
          onSaved={(asked, savedSupplierId) => {
            setAdding(null);
            setQuestions(asked);
            void queryClient.invalidateQueries({ queryKey: ["prices"] });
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
