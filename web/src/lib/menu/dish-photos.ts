import { CATALOG_DISHES, type CatalogDish } from "@/data/dish-catalog";
import { DISH_PHOTO_IDS } from "@/data/dish-photo-ids";
import { foldSpelling, searchDishes } from "@/lib/menu/catalog-search";
import { LIBRARY_PREFIX } from "@/lib/menu/image-url";

/**
 * Our own dish photos (public/dishes/<dish-id>.webp). They stand in until an
 * owner uploads a picture of their own plate, so matching is deliberately
 * strict: no photo is better than the wrong one, and a meat photo must never
 * land on a veg dish or the other way round.
 */

const BUILT_IN = new Set<string>(DISH_PHOTO_IDS);

/** The team's changes to the library, from the admin console. */
export type Library = { hiddenPhotos: readonly string[]; photos: Readonly<Record<string, string>> };
const AS_SHIPPED: Library = { hiddenPhotos: [], photos: {} };

const hasPhoto = (id: string, library: Library) =>
  !library.hiddenPhotos.includes(id) && (BUILT_IN.has(id) || Object.hasOwn(library.photos, id));

export type DishPhoto = { dish: CatalogDish; url: string };

export const dishPhotoUrl = (dishId: string) => `${LIBRARY_PREFIX}${dishId}.webp`;

/**
 * The library photo for a catalogue dish, or "" when we don't have one. This
 * is the address a dish keeps; `shownPhoto` turns it into what to display.
 */
export const catalogPhoto = (dishId: string, library: Library = AS_SHIPPED) =>
  hasPhoto(dishId, library) ? dishPhotoUrl(dishId) : "";

/**
 * What to show for a saved photo. Our own can be replaced or taken down by
 * the team, and every menu using it follows. Owners' uploads pass through.
 */
export function shownPhoto(url: string | undefined, library: Library): string | undefined {
  if (!url?.startsWith(LIBRARY_PREFIX)) return url || undefined;
  const id = url.slice(LIBRARY_PREFIX.length).replace(/\.webp$/, "");
  return hasPhoto(id, library) ? (library.photos[id] ?? url) : undefined;
}

const words = (text: string) => new Set(text.split(" ").map(foldSpelling));

/** Words that say what a dish is made of. Both names must agree on these. */
const MEAT = words(
  "chicken murgh murg mutton gosht lamb goat keema kheema egg anda omelette fish machli prawn prawns jhinga shrimp crab beef pork bacon ham pepperoni salami sausage seafood tuna duck turkey",
);
const VEG_MAIN = words(
  "paneer mushroom gobi aloo soya chaap corn palak rajma chole dal baingan bhindi matar tofu cheese",
);
/** Words that don't change what the plate looks like. */
const FILLER = words(
  "special spl classic fresh hot homemade famous our the best signature delicious tasty style desi authentic original regular large small medium full half plate pcs pc piece pieces jumbo mini",
);

/** The dish itself, without sizes, brackets and "with ..." endings. */
function coreName(name: string): string[] {
  const core = name
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/\s(?:with|served|w\/)\s.*$/, " ")
    .replace(/\bnon[\s-]*veg(?:etarian)?\b/g, " nonveg ")
    .replace(/\d+/g, " ");
  return foldSpelling(core)
    .split(" ")
    .filter((word) => word && !FILLER.has(word));
}

type Entry = { dish: CatalogDish; words: string[] };
const indexes = new WeakMap<Library, Entry[]>();

function photoIndex(library: Library): Entry[] {
  const known = indexes.get(library);
  if (known) return known;
  const index = CATALOG_DISHES.filter((dish) => hasPhoto(dish.id, library))
    .flatMap((dish) => [dish.name, ...dish.aliases].map((name) => ({ dish, words: coreName(name) })))
    .filter((entry) => entry.words.length > 0);
  indexes.set(library, index);
  return index;
}

const pick = (list: string[], from: Set<string>) =>
  list.filter((word) => from.has(word)).sort().join(" ");

/** Does the photo agree with the dish's veg mark, when it has one? */
function dietAgrees(dish: CatalogDish, tags: readonly string[]): boolean {
  if (tags.includes("non-veg")) return dish.tags.includes("non-veg");
  if (tags.includes("veg") || tags.includes("vegan")) return dish.tags.includes("veg");
  return true;
}

/**
 * The library photo for a dish name as an owner would type it, or null.
 * Matches the whole name, or a name that ends in a known dish ("Cheese
 * Masala Dosa" → Masala Dosa) as long as the main ingredients are the same.
 */
export function matchDishPhoto(
  name: string,
  tags: readonly string[] = [],
  library: Library = AS_SHIPPED,
): DishPhoto | null {
  const typed = coreName(name);
  if (!typed.length || typed.join("").length < 3) return null;
  const key = typed.join(" ");

  let best: Entry | null = null;
  for (const entry of photoIndex(library)) {
    if (!dietAgrees(entry.dish, tags)) continue;
    if (entry.words.join(" ") === key) {
      best = entry;
      break;
    }
    // One generic word ("tea", "roll") is too little to go on inside a longer name.
    if (entry.words.length < 2 || entry.words.length >= typed.length) continue;
    if (typed.slice(-entry.words.length).join(" ") !== entry.words.join(" ")) continue;
    if (typed.includes("nonveg") !== entry.words.includes("nonveg")) continue;
    if (pick(typed, MEAT) !== pick(entry.words, MEAT)) continue;
    if (pick(typed, VEG_MAIN) !== pick(entry.words, VEG_MAIN)) continue;
    if (!best || entry.words.length > best.words.length) best = entry;
  }
  return best ? { dish: best.dish, url: dishPhotoUrl(best.dish.id) } : null;
}

/** Photos to offer in the picker: closest names first, then the same section. */
export function searchDishPhotos(
  query: string,
  { tags = [], limit = 60, library = AS_SHIPPED }: { tags?: readonly string[]; limit?: number; library?: Library } = {},
): DishPhoto[] {
  const allowed = (dish: CatalogDish) => hasPhoto(dish.id, library) && dietAgrees(dish, tags);
  const found = searchDishes(query, { limit: 40 }).filter(allowed);
  const seen = new Set(found.map((dish) => dish.id));
  const section = found[0]?.categoryId;
  const near = CATALOG_DISHES.filter(
    (dish) => allowed(dish) && !seen.has(dish.id) && (!section || dish.categoryId === section),
  );
  return [...found, ...near]
    .slice(0, limit)
    .map((dish) => ({ dish, url: dishPhotoUrl(dish.id) }));
}
