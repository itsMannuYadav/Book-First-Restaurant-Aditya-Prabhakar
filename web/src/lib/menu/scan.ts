import { z } from "zod";
import { CATALOG_CATEGORIES } from "@/data/dish-catalog";
import { foldSpelling, matchCatalogCategory, searchDishes } from "@/lib/menu/catalog-search";
import { matchDishPhoto, type Library } from "@/lib/menu/dish-photos";
import { MAX_CHOICE_NAME, MAX_VARIANTS, newChoiceId } from "@/lib/menu/choices";
import type { MenuItemInput } from "@/lib/validators/forms";
import type { Category } from "@/types";

/** Photos (or PDF pages) read in one go. */
export const MAX_SCAN_PAGES = 8;
/** Vercel refuses bodies over 4.5 MB; base64 adds a third. */
export const MAX_SCAN_BYTES = 3 * 1024 * 1024;
const MAX_PRICE = 1_000_000;

/** What the AI returns for one page. Prices it can't read are null, never guessed. */
export const scanResultSchema = z.object({
  isMenu: z.boolean(),
  sections: z.array(
    z.object({
      name: z.string(),
      dishes: z.array(
        z.object({
          name: z.string(),
          description: z.string(),
          price: z.number().nullable(),
          portions: z.array(z.object({ name: z.string(), price: z.number().nullable() })),
          diet: z.enum(["veg", "non-veg", "unknown"]),
          unsure: z.boolean(),
        }),
      ),
    }),
  ),
});
export type ScanResult = z.infer<typeof scanResultSchema>;

/** One dish on the review screen. Prices are text while the owner edits them. */
export type ScanRow = {
  key: string;
  section: string;
  name: string;
  description: string;
  diet: "veg" | "non-veg" | "";
  portions: string[];
  prices: string[];
  imageUrl: string;
  /** The AI wasn't sure it read this right. */
  unsure: boolean;
  /** Already on the owner's menu, so left unticked. */
  duplicate: boolean;
  selected: boolean;
};

const tidy = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);
const priceText = (price: number | null) =>
  price !== null && Number.isFinite(price) && price > 0 && price <= MAX_PRICE
    ? String(Math.round(price * 100) / 100)
    : "";

export const isPrice = (text: string) => {
  const value = Number(text);
  return text.trim() !== "" && value > 0 && value <= MAX_PRICE;
};

/** Pages → rows to review: tidied, de-duplicated, with our photo when we know the dish. */
export function toScanRows(pages: ScanResult[], existingNames: Iterable<string>, library?: Library): ScanRow[] {
  const existing = new Set([...existingNames].map(foldSpelling));
  const seen = new Set<string>();
  const rows: ScanRow[] = [];

  for (const page of pages) {
    for (const section of page.sections) {
      const sectionName = tidy(section.name, 60) || "Menu";
      for (const dish of section.dishes) {
        const name = tidy(dish.name, 120);
        const folded = foldSpelling(name) || name.toLowerCase();
        if (!name || seen.has(`${folded}|${foldSpelling(sectionName)}`)) continue;
        seen.add(`${folded}|${foldSpelling(sectionName)}`);

        const portions = dish.portions
          .map((p) => ({ name: tidy(p.name, MAX_CHOICE_NAME), price: priceText(p.price) }))
          .filter((p) => p.name)
          .slice(0, MAX_VARIANTS);
        // A single "portion" is just the price.
        const split = portions.length >= 2;
        const known = searchDishes(name, { limit: 1 })[0];
        const sameDish = known && foldSpelling(known.name) === folded ? known : undefined;
        // What's printed wins; the catalogue only fills a gap.
        const diet =
          dish.diet !== "unknown"
            ? dish.diet
            : sameDish
              ? sameDish.tags.includes("veg")
                ? "veg"
                : "non-veg"
              : "";
        const duplicate = existing.has(folded);
        rows.push({
          key: `scan-${rows.length}`,
          section: sectionName,
          name,
          description: tidy(dish.description, 300) || sameDish?.description || "",
          diet,
          portions: split ? portions.map((p) => p.name) : [],
          prices: split
            ? portions.map((p) => p.price)
            : [priceText(dish.price) || portions[0]?.price || ""],
          imageUrl: matchDishPhoto(name, diet ? [diet] : [], library)?.url ?? "",
          unsure: dish.unsure,
          duplicate,
          selected: !duplicate,
        });
      }
    }
  }
  return rows;
}

export const rowReady = (row: ScanRow) => row.name.trim() !== "" && row.prices.every(isPrice);

/** The owner's category a scanned section belongs to, or null when it needs a new one. */
export function categoryForSection(section: string, categories: Category[]): Category | null {
  const folded = foldSpelling(section);
  const exact = categories.find((c) => foldSpelling(c.name) === folded);
  if (exact) return exact;
  // "Appetisers" on paper and "Starters" in the app are the same shelf, but a
  // loose match would fold "Veg Starters" and "Non Veg Starters" together.
  const known = CATALOG_CATEGORIES.find((c) => [c.name, ...c.aliases].some((n) => foldSpelling(n) === folded));
  if (!known || /veg/i.test(section)) return null;
  return categories.find((c) => foldSpelling(c.name) === foldSpelling(known.name)) ?? null;
}

export const iconForSection = (section: string) => matchCatalogCategory(section)?.icon ?? "🍽️";

export function rowToItem(row: ScanRow, categoryId: string): MenuItemInput {
  const prices = row.prices.map(Number);
  return {
    categoryId,
    name: row.name.trim(),
    description: row.description,
    price: Math.min(...prices),
    badge: "",
    tags: row.diet ? [row.diet] : [],
    isAvailable: true,
    imageUrl: row.imageUrl,
    variants: row.portions.map((name, i) => ({ id: newChoiceId(), name, price: prices[i] })),
    addons: [],
    videoUrl: "",
  };
}
