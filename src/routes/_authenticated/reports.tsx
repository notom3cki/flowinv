import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Star } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Field, SelectField, TextField } from "@/components/form-bits";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { contractHistory, listHistoryProducts, listReportLines } from "@/lib/data";
import { eur, shortDate } from "@/lib/format";
import { overchargedProducts, previousMonth, priceHistory, spendingByMonth, totalOverpaid } from "@/lib/reports";
import { formatPack } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Reports — InvFlow" },
      { name: "description", content: "Spending by month and supplier, price history of a product and the total overpaid against contract prices." },
      { property: "og:title", content: "Reports — InvFlow" },
      { property: "og:description", content: "Spending by month and supplier, price history of a product and the total overpaid against contract prices." },
    ],
  }),
  component: ReportsPage,
});

const monthLabel = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, 1)).toLocaleDateString("en-IE", { month: "short", year: "numeric", timeZone: "UTC" });
};
const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IE", { day: "numeric", month: "short", timeZone: "UTC" });
const euroTick = (v: number) => `€${Math.round(v * 100) / 100}`;

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl bg-muted p-6 text-center text-muted-foreground">{children}</p>
);

const tooltipRow = (label: ReactNode, value: number) => (
  <span className="flex w-full justify-between gap-4">
    <span className="text-muted-foreground">{label}</span>
    <span className="tabular font-semibold text-foreground">{eur(value)}</span>
  </span>
);

function ReportsPage() {
  const lines = useQuery({ queryKey: ["report-lines"], queryFn: listReportLines });
  const products = useQuery({ queryKey: ["history-products"], queryFn: listHistoryProducts });
  const [choice, setChoice] = useState("");
  const [find, setFind] = useState("");

  const all = useMemo(() => lines.data ?? [], [lines.data]);
  const spending = useMemo(() => spendingByMonth(all), [all]);
  const overpaid = useMemo(() => totalOverpaid(all), [all]);
  const overcharged = useMemo(() => {
    const { from, to } = previousMonth(new Date().toISOString().slice(0, 10));
    return { month: monthLabel(from.slice(0, 7)), products: overchargedProducts(all, from, to) };
  }, [all]);

  // Start on an item that has a price difference, so the chart shows something useful.
  const suggested = all.find((l) => l.result === "price_diff" && l.matched_supplier_product_id)?.matched_supplier_product_id;
  const productList = products.data ?? [];
  const productId = choice || (suggested && productList.some((p) => p.id === suggested) ? suggested : productList[0]?.id) || "";
  const product = productList.find((p) => p.id === productId);
  const term = find.trim().toLowerCase();
  const options = productList.filter((p) => p.id === productId || !term || p.label.toLowerCase().includes(term));

  const history = useQuery({
    queryKey: ["contract-history", productId],
    queryFn: () => contractHistory(productId),
    enabled: Boolean(productId),
  });
  const points = useMemo(
    () =>
      product && history.data
        ? priceHistory(
            product,
            history.data,
            all.filter((l) => l.matched_supplier_product_id === product.id),
            new Date().toISOString().slice(0, 10),
          )
        : [],
    [product, history.data, all],
  );

  const spendConfig: ChartConfig = Object.fromEntries(
    spending.suppliers.map((s, i) => [`s${i}`, { label: s.name, color: `var(--chart-${(i % 5) + 1})` }]),
  );
  const spendData = spending.months.map((m) => ({
    month: monthLabel(m.month),
    ...Object.fromEntries(spending.suppliers.map((s, i) => [`s${i}`, m.bySupplier[s.id] ?? 0])),
  }));
  const historyConfig: ChartConfig = {
    contract: { label: "Contract price", color: "var(--chart-1)" },
    paid: { label: "Paid on invoice", color: "var(--chart-4)" },
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Reports</h1>
      {lines.isError && <p className="text-destructive">Could not load the invoice data.</p>}

      <section className="rounded-2xl bg-danger-soft p-5">
        <p className="text-sm font-semibold text-destructive">Total overpaid</p>
        <p className="tabular text-4xl font-bold text-destructive">{lines.isLoading ? "…" : eur(overpaid.amount)}</p>
        <p className="mt-1 text-sm text-foreground">
          {overpaid.lines === 0
            ? "No invoice line was charged above the contract price."
            : `Charged above the contract price on ${overpaid.lines} invoice line${overpaid.lines === 1 ? "" : "s"}.`}
        </p>
      </section>

      <Card title="Overcharged products" hint={`Charged above the contract price last month (${overcharged.month}). Tap an invoice to open it.`}>
        {overcharged.products.length === 0 ? (
          <Empty>{lines.isLoading ? "Loading…" : `No product was overcharged in ${overcharged.month}.`}</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {overcharged.products.map((p) => (
              <li key={p.key} className="flex flex-col gap-1 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold text-foreground">{p.description}</span>
                  <span className="tabular shrink-0 font-semibold text-destructive">+{eur(p.overpaid)}</span>
                </div>
                {p.supplier && <span className="text-sm text-muted-foreground">{p.supplier}</span>}
                <ul className="mt-1 flex flex-col gap-1.5">
                  {p.invoices.map((i) => (
                    <li key={i.lineId}>
                      <Link
                        to="/invoices"
                        search={{ invoice: i.invoiceId }}
                        className="flex min-h-12 items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-foreground transition-colors hover:bg-secondary"
                      >
                        <Star className="size-4 shrink-0 fill-warning text-warning" aria-label="Overcharged" />
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold underline underline-offset-2">
                            {i.invoiceNumber ? `Invoice ${i.invoiceNumber}` : "Invoice without number"}
                          </span>
                          <span className="text-muted-foreground"> · {shortDate(i.date)}</span>
                        </span>
                        <span className="tabular shrink-0 text-destructive">
                          +{eur(i.overpaid)}
                          {i.percent != null && ` (+${i.percent}%)`}
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Spending by month and supplier" hint="Cases × price per case from checked invoices. Lines waiting for review are not counted.">
        {spendData.length === 0 ? (
          <Empty>{lines.isLoading ? "Loading…" : "No invoices yet. Spending appears here after the first invoice is checked."}</Empty>
        ) : (
          <>
            <ChartContainer config={spendConfig} className="aspect-auto h-64 w-full">
              <BarChart data={spendData} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={euroTick} />
                <ChartTooltip
                  content={<ChartTooltipContent formatter={(value, name) => tooltipRow(spendConfig[String(name)]?.label ?? name, Number(value))} />}
                />
                {spending.suppliers.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
                {spending.suppliers.map((s, i) => (
                  <Bar
                    key={s.id}
                    dataKey={`s${i}`}
                    stackId="spend"
                    fill={`var(--color-s${i})`}
                    radius={i === spending.suppliers.length - 1 ? [6, 6, 0, 0] : 0}
                    maxBarSize={72}
                  />
                ))}
              </BarChart>
            </ChartContainer>
            <ul className="divide-y divide-border text-sm">
              {[...spending.months].reverse().map((m) => (
                <li key={m.month} className="flex flex-col gap-0.5 py-2">
                  <span className="flex justify-between font-semibold text-foreground">
                    {monthLabel(m.month)} <span className="tabular">{eur(m.total)}</span>
                  </span>
                  {spending.suppliers
                    .filter((s) => m.bySupplier[s.id])
                    .map((s) => (
                      <span key={s.id} className="flex justify-between text-muted-foreground">
                        {s.name} <span className="tabular">{eur(m.bySupplier[s.id])}</span>
                      </span>
                    ))}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card title="Price history" hint="Contract price of one item over time, with what invoices charged for it.">
        {productList.length === 0 ? (
          <Empty>{products.isLoading ? "Loading…" : "Add prices to the price list to see their history."}</Empty>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
              <Field label="Find">
                <TextField type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Name or code" />
              </Field>
              <Field label="Product">
                <SelectField value={productId} onChange={(e) => setChoice(e.target.value)}>
                  {options.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </SelectField>
              </Field>
            </div>
            {product && (
              <p className="text-sm text-muted-foreground">
                Prices per case of {formatPack(product.pack_size, product.pack_unit, product.units_in_case)}. Invoices with another case size are
                converted to this pack.
              </p>
            )}
            {history.isError && <p className="text-destructive">Could not load the price history.</p>}
            {points.length === 0 ? (
              <Empty>{history.isLoading ? "Loading…" : "No prices recorded for this item yet."}</Empty>
            ) : (
              <>
                <ChartContainer config={historyConfig} className="aspect-auto h-64 w-full">
                  <LineChart data={points} margin={{ left: 0, right: 12, top: 8 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={dayLabel} minTickGap={24} />
                    <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={euroTick} domain={["auto", "auto"]} />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          labelFormatter={(label) => shortDate(String(label))}
                          formatter={(value, name) => tooltipRow(historyConfig[String(name)]?.label ?? name, Number(value))}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Line dataKey="contract" type="stepAfter" stroke="var(--color-contract)" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                    <Line dataKey="paid" type="linear" stroke="var(--color-paid)" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                  </LineChart>
                </ChartContainer>
                <ul className="divide-y divide-border text-sm">
                  {[...points]
                    .reverse()
                    .filter((p, i, list) => p.paid != null || p.contract !== list[i + 1]?.contract)
                    .map((p) => (
                      <li key={p.date} className="flex justify-between gap-3 py-2">
                        <span className="text-muted-foreground">{shortDate(p.date)}</span>
                        <span className="tabular text-right text-foreground">
                          {p.paid != null ? `Paid ${eur(p.paid)} · contract ${eur(p.contract)}` : `Contract ${eur(p.contract)}`}
                        </span>
                      </li>
                    ))}
                </ul>
              </>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
