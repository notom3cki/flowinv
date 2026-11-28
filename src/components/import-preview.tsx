import { Plus, Trash2, TriangleAlert, X } from "lucide-react";
import { memo, useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { fieldClass, SelectField } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { savePrices, updateImport, type ImportRow, type LinkQuestion, type PriceImport, type Supplier } from "@/lib/data";
import { rowProblem, toPriceInput } from "@/lib/import-rows";
import { PACK_UNITS } from "@/lib/units";
import { cn } from "@/lib/utils";

const PAGE = 60;
const COLS = "md:grid-cols-[7rem_minmax(0,1fr)_5.5rem_5.5rem_5.5rem_7.5rem_3rem]";

function Cell(props: {
  label: string;
  className?: string;
  value: string;
  onChange: (v: string) => void;
  inputMode?: "decimal" | "numeric" | "text";
}) {
  return (
    <label className={cn("flex flex-col gap-1 text-xs font-medium text-muted-foreground", props.className)}>
      <span className="md:sr-only">{props.label}</span>
      <input
        className={cn(fieldClass, "h-11 px-2.5")}
        value={props.value}
        inputMode={props.inputMode ?? "text"}
        onChange={(e) => props.onChange(props.inputMode === "decimal" ? e.target.value.replace(",", ".") : e.target.value)}
      />
    </label>
  );
}

const Row = memo(function Row(props: {
  row: ImportRow;
  onChange: (key: string, patch: Partial<ImportRow>) => void;
  onRemove: (key: string) => void;
}) {
  const { row, onChange } = props;
  const problem = rowProblem(row);
  const set = (field: keyof ImportRow) => (v: string) => onChange(row.key, { [field]: v });
  const units = PACK_UNITS.includes(row.pack_unit as (typeof PACK_UNITS)[number]) ? PACK_UNITS : [row.pack_unit, ...PACK_UNITS];
  return (
    <li className={cn("px-3 py-3 md:px-4 md:py-2", problem && "bg-danger-soft")}>
      <div className={cn("grid grid-cols-6 items-end gap-2", COLS)}>
        <Cell label="Code" className="col-span-3 md:col-span-1" value={row.code} onChange={set("code")} />
        <Cell
          label="Price per case (EUR)"
          className="col-span-3 md:order-6 md:col-span-1"
          inputMode="decimal"
          value={row.price_per_case}
          onChange={set("price_per_case")}
        />
        <Cell label="Description" className="col-span-6 md:col-span-1" value={row.description} onChange={set("description")} />
        <Cell label="Pack size" className="col-span-2 md:col-span-1" inputMode="decimal" value={row.pack_size} onChange={set("pack_size")} />
        <label className="col-span-2 flex flex-col gap-1 text-xs font-medium text-muted-foreground md:col-span-1">
          <span className="md:sr-only">Unit</span>
          <select className={cn(fieldClass, "h-11 px-2")} value={row.pack_unit} onChange={(e) => set("pack_unit")(e.target.value)}>
            {units.map((u) => (
              <option key={u} value={u}>
                {u || "—"}
              </option>
            ))}
          </select>
        </label>
        <Cell label="Units in case" className="col-span-2 md:col-span-1" inputMode="numeric" value={row.units_in_case} onChange={set("units_in_case")} />
        <Button
          type="button"
          variant="ghost"
          size="touch"
          className="col-span-6 text-muted-foreground md:order-7 md:col-span-1 md:px-0"
          onClick={() => props.onRemove(row.key)}
          aria-label={`Remove ${row.description || "row"}`}
        >
          <Trash2 /> <span className="md:hidden">Remove row</span>
        </Button>
      </div>
      {(problem || row.note) && (
        <p className={cn("mt-2 flex items-center gap-1.5 text-sm", problem ? "text-destructive" : "text-warning")}>
          <TriangleAlert className="size-4 shrink-0" />
          {[problem, row.note].filter(Boolean).join(". ")}
        </p>
      )}
    </li>
  );
});

/** Full-screen editable preview of an uploaded price list. Nothing is saved as a contract price until "Approve". */
export function ImportPreview(props: {
  imp: PriceImport;
  suppliers: Supplier[];
  onClose: () => void;
  onApproved: (questions: LinkQuestion[], saved: number) => void;
}) {
  const { imp } = props;
  const [rows, setRows] = useState<ImportRow[]>(imp.rows_json);
  const [supplierId, setSupplierId] = useState(imp.supplier_id);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  const [busy, setBusy] = useState(false);

  const change = useCallback((key: string, patch: Partial<ImportRow>) => {
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }, []);
  const remove = useCallback((key: string) => setRows((all) => all.filter((r) => r.key !== key)), []);

  const problems = useMemo(() => rows.filter((r) => rowProblem(r)).length, [rows]);
  const shown = (onlyProblems ? rows.filter((r) => rowProblem(r)) : rows).slice(0, visible);
  const shownTotal = onlyProblems ? problems : rows.length;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const saveForLater = () =>
    run(async () => {
      await updateImport(imp.id, { rows_json: rows, supplier_id: supplierId });
      props.onClose();
    });

  const discard = () => {
    if (!window.confirm("Discard this price list? Nothing from it will be saved.")) return;
    void run(async () => {
      await updateImport(imp.id, { status: "rejected", rows_json: rows });
      props.onClose();
    });
  };

  const approve = () =>
    run(async () => {
      if (rows.length === 0) throw new Error("There are no rows to approve.");
      if (problems > 0) {
        setOnlyProblems(true);
        throw new Error(`Fix or remove ${problems} row${problems === 1 ? "" : "s"} first.`);
      }
      const { saved, questions } = await savePrices(rows.map((r) => toPriceInput(r, supplierId)), imp.filename);
      await updateImport(imp.id, { status: "approved", rows_json: rows, supplier_id: supplierId });
      props.onApproved(questions, saved);
    });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background" role="dialog" aria-label="Check extracted prices">
      <header className="border-b border-border px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold">Check extracted prices</h2>
            <p className="truncate text-sm text-muted-foreground">{imp.filename}</p>
          </div>
          <Button variant="outline" size="touch" disabled={busy} onClick={saveForLater}>
            <X /> Later
          </Button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4">
          <div className="grid gap-3 md:grid-cols-[16rem_1fr] md:items-center">
            <SelectField aria-label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {props.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <p className="text-sm text-muted-foreground">
              {rows.length} row{rows.length === 1 ? "" : "s"} found. Edit anything that looks wrong. Prices are saved only when you
              approve.
            </p>
          </div>

          {problems > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-warning-soft p-3 text-sm">
              <span className="font-medium text-foreground">
                {problems} row{problems === 1 ? " needs" : "s need"} fixing
              </span>
              <Button variant="outline" size="sm" onClick={() => setOnlyProblems((v) => !v)}>
                {onlyProblems ? "Show all rows" : "Show only these"}
              </Button>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
            <div
              className={cn(
                "hidden gap-2 border-b border-border bg-muted px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid",
                COLS,
              )}
            >
              <span>Code</span>
              <span>Description</span>
              <span>Pack size</span>
              <span>Unit</span>
              <span>Units</span>
              <span>Price / case</span>
              <span />
            </div>
            <ul className="divide-y divide-border">
              {shown.map((row) => (
                <Row key={row.key} row={row} onChange={change} onRemove={remove} />
              ))}
            </ul>
            {shown.length === 0 && <p className="p-6 text-center text-muted-foreground">No rows.</p>}
          </div>

          {shownTotal > visible && (
            <Button variant="outline" size="touch" onClick={() => setVisible((v) => v + PAGE)}>
              Show {Math.min(PAGE, shownTotal - visible)} more ({shownTotal - visible} hidden)
            </Button>
          )}
          <Button
            variant="ghost"
            size="touch"
            onClick={() => {
              setRows((all) => [
                ...all,
                { key: crypto.randomUUID(), code: "", description: "", pack_size: "", pack_unit: "kg", units_in_case: "1", price_per_case: "", note: "" },
              ]);
              setVisible(rows.length + 1);
            }}
          >
            <Plus /> Add a row
          </Button>
        </div>
      </div>

      <footer className="border-t border-border bg-card px-4 pt-3 pb-safe">
        <div className="mx-auto grid max-w-5xl grid-cols-[auto_1fr] gap-3">
          <Button variant="outline" size="xl" disabled={busy} onClick={discard}>
            Discard
          </Button>
          <Button size="xl" disabled={busy} onClick={approve}>
            {busy ? "Saving…" : `Approve ${rows.length} row${rows.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      </footer>
    </div>
  );
}
