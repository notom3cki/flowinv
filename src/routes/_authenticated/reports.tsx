import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Reports — InvFlow" },
      { name: "description", content: "Reports in InvFlow." },
      { property: "og:title", content: "Reports — InvFlow" },
      { property: "og:description", content: "Reports in InvFlow." },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Reports</h1>
      <p className="rounded-2xl border border-border bg-card p-6 text-muted-foreground">Spending, price history and overpaid totals are not built yet.</p>
    </div>
  );
}
