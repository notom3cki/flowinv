import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/invoices")({
  head: () => ({
    meta: [
      { title: "Invoices — InvFlow" },
      { name: "description", content: "Invoices in InvFlow." },
      { property: "og:title", content: "Invoices — InvFlow" },
      { property: "og:description", content: "Invoices in InvFlow." },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Invoices</h1>
      <p className="rounded-2xl border border-border bg-card p-6 text-muted-foreground">Invoice photos and the check against your price list are not built yet.</p>
    </div>
  );
}
