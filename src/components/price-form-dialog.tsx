import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Field, SelectField, TextField } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deletePrice, savePrices, type LinkQuestion, type Supplier } from "@/lib/data";
import { eur } from "@/lib/format";
import { baseQuantityPerCase, PACK_UNITS, pricePerBaseUnit, trimNumber } from "@/lib/units";

export type PriceFormInitial = {
  id?: string;
  supplier_id?: string | null;
  supplier_code?: string | null;
  description?: string | null;
  pack_size?: number | null;
  pack_unit?: string | null;
  units_in_case?: number | null;
  price_per_case?: number | null;
};

const text = (v: number | null | undefined) => (v == null ? "" : String(v));

/** Add or edit one contract price. Mount it only while open so the fields start from `initial`. */
export function PriceFormDialog(props: {
  title: string;
  description?: string;
  suppliers: Supplier[];
  initial: PriceFormInitial;
  sourceFile?: string | null;
  onClose: () => void;
  onSaved: (questions: LinkQuestion[], supplierId: string) => void;
}) {
  const { initial, suppliers } = props;
  const [supplierId, setSupplierId] = useState(initial.supplier_id ?? suppliers[0]?.id ?? "");
  const [code, setCode] = useState(initial.supplier_code ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [packSize, setPackSize] = useState(text(initial.pack_size));
  const [packUnit, setPackUnit] = useState((initial.pack_unit ?? "kg").toLowerCase());
  const [units, setUnits] = useState(text(initial.units_in_case ?? 1));
  const [price, setPrice] = useState(text(initial.price_per_case));
  const [busy, setBusy] = useState(false);

  const size = Number(packSize);
  const count = Number(units);
  const amount = Number(price);
  const content = baseQuantityPerCase(size, packUnit, count);
  const perBase = amount > 0 ? pricePerBaseUnit(amount, size, packUnit, count) : null;
  const unitOptions = PACK_UNITS.includes(packUnit as (typeof PACK_UNITS)[number]) ? PACK_UNITS : [...PACK_UNITS, packUnit];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supplierId) return void toast.error("Choose a supplier");
    if (!(size > 0) || !(count >= 1) || !Number.isInteger(count)) return void toast.error("Check the pack size and units in case");
    if (!(amount > 0)) return void toast.error("Enter the price per case");
    setBusy(true);
    try {
      const { questions } = await savePrices(
        [
          {
            ...(initial.id ? { id: initial.id } : {}),
            supplier_id: supplierId,
            supplier_code: code.trim(),
            description: description.trim(),
            pack_size: size,
            pack_unit: packUnit,
            units_in_case: count,
            price_per_case: Math.round(amount * 100) / 100,
          },
        ],
        props.sourceFile ?? null,
      );
      toast.success("Price saved");
      props.onSaved(questions, supplierId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!initial.id || !window.confirm("Delete this item and its price history?")) return;
    setBusy(true);
    try {
      await deletePrice(initial.id);
      toast.success("Deleted");
      props.onSaved([], supplierId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{props.title}</DialogTitle>
          <DialogDescription>{props.description ?? "The price is always for one case, never per kg."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-6 gap-3">
          <Field label="Supplier" className="col-span-6">
            <SelectField value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label="Product code" className="col-span-6 sm:col-span-2">
            <TextField value={code} onChange={(e) => setCode(e.target.value)} required autoCapitalize="characters" />
          </Field>
          <Field label="Description" className="col-span-6 sm:col-span-4">
            <TextField value={description} onChange={(e) => setDescription(e.target.value)} required />
          </Field>
          <Field label="Pack size" className="col-span-2">
            <TextField inputMode="decimal" value={packSize} onChange={(e) => setPackSize(e.target.value.replace(",", "."))} required />
          </Field>
          <Field label="Unit" className="col-span-2">
            <SelectField value={packUnit} onChange={(e) => setPackUnit(e.target.value)}>
              {unitOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label="Units in case" className="col-span-2">
            <TextField inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} required />
          </Field>
          <Field label="Price per case (EUR)" className="col-span-6">
            <TextField inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(",", "."))} required />
          </Field>
          <p className="col-span-6 min-h-5 text-sm text-muted-foreground">
            {content && `One case = ${trimNumber(content.qty)} ${content.base}`}
            {content && perBase != null && ` · ${eur(perBase)} per ${content.base} (for comparing only)`}
          </p>
          <Button type="submit" size="xl" disabled={busy} className="col-span-6">
            {busy ? "Saving…" : "Save price"}
          </Button>
          {initial.id && (
            <Button type="button" variant="ghost" size="touch" disabled={busy} onClick={remove} className="col-span-6 text-destructive">
              Delete item
            </Button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
