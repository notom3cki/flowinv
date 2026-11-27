const EUR = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
export const eur = (n: number | null | undefined) => (n == null ? "—" : EUR.format(n));
export const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric" }) : "—";
