import type { MenuItemChoice } from "@/types";

/** Limits keep documents small and the guest sheet readable. */
export const MAX_VARIANTS = 6;
export const MAX_ADDONS = 12;
export const MAX_CHOICE_NAME = 40;

type Priced = {
  price: number;
  variants?: MenuItemChoice[];
  addons?: MenuItemChoice[];
};

export function hasChoices(item: Priced): boolean {
  return Boolean(item.variants?.length || item.addons?.length);
}

/** Lowest price a guest can pay — shown as "from ₹…" on the card. */
export function startingPrice(item: Priced): number {
  if (item.variants?.length) {
    return Math.min(...item.variants.map((v) => v.price));
  }
  return item.price;
}

export function unitPrice(
  item: Priced,
  variant: MenuItemChoice | undefined,
  addons: MenuItemChoice[],
): number {
  const base = variant ? variant.price : item.price;
  return base + addons.reduce((sum, a) => sum + a.price, 0);
}

export function describeChoices(
  variant: MenuItemChoice | undefined,
  addons: MenuItemChoice[],
): string | undefined {
  const parts = [variant?.name, ...addons.map((a) => a.name)].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

/** Stable cart key: same dish + same choices = same line. */
export function lineKey(
  itemId: string,
  variantId?: string,
  addonIds: string[] = [],
): string {
  return [itemId, variantId ?? "", [...addonIds].sort().join(",")].join("|");
}

/** Short random id for a new choice row in the owner form. */
export function newChoiceId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Read choices from untrusted storage (Firestore / JSON): drop malformed rows,
 * trim names, clamp prices, cap the count.
 */
export function parseChoices(raw: unknown, max: number): MenuItemChoice[] {
  if (!Array.isArray(raw)) return [];
  const out: MenuItemChoice[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id.trim() : "";
    const name = typeof r.name === "string" ? r.name.trim() : "";
    const price = Number(r.price);
    if (!id || !name || seen.has(id) || !Number.isFinite(price) || price < 0) {
      continue;
    }
    seen.add(id);
    out.push({ id, name: name.slice(0, MAX_CHOICE_NAME), price });
    if (out.length >= max) break;
  }
  return out;
}
