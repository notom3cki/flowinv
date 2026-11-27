import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/new-products")({
  head: () => ({
    meta: [
      { title: "New products — InvFlow" },
      { name: "description", content: "New products in InvFlow." },
      { property: "og:title", content: "New products — InvFlow" },
      { property: "og:description", content: "New products in InvFlow." },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">New products</h1>
      <p className="rounded-2xl border border-border bg-card p-6 text-muted-foreground">The list of invoice items missing from the price list is not built yet.</p>
    </div>
  );
}
