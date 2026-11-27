// Decides, in plain code, whether a supplier item belongs on an existing shared product card.

export type ProductCard = { id: string; name: string; base_unit: string };
export type LinkDecision =
  | { type: "link"; productId: string }
  | { type: "ask"; productId: string; productName: string }
  | { type: "new" };

/** At or above this similarity (and below an exact match) the user is asked. */
export const ASK_THRESHOLD = 0.5;

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function similarity(a: string, b: string): number {
  const ta = new Set(normalizeName(a).split(" ").filter(Boolean));
  const tb = new Set(normalizeName(b).split(" ").filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

/** `rejected` holds card ids the user already said are NOT this item. */
export function decideLink(
  description: string,
  baseUnit: string,
  cards: ProductCard[],
  rejected: ReadonlySet<string>,
): LinkDecision {
  let best: ProductCard | null = null;
  let bestScore = 0;
  for (const card of cards) {
    if (card.base_unit !== baseUnit || rejected.has(card.id)) continue;
    const score = normalizeName(card.name) === normalizeName(description) ? 1 : similarity(card.name, description);
    if (score > bestScore) {
      best = card;
      bestScore = score;
    }
  }
  if (best && bestScore === 1) return { type: "link", productId: best.id };
  if (best && bestScore >= ASK_THRESHOLD)
    return { type: "ask", productId: best.id, productName: best.name };
  return { type: "new" };
}
