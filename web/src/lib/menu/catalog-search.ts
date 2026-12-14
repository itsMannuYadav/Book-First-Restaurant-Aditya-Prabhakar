import {
  CATALOG_CATEGORIES,
  CATALOG_DISHES,
  type CatalogCategory,
  type CatalogDish,
  type Region,
} from "@/data/dish-catalog";

/**
 * Folds the many ways Indian dish names get spelt onto one form, so
 * "panner", "chilly", "golgappe" and "biriyani" still find the dish:
 * lower case, no punctuation, ph→f, w→v, z→j, ee→i, oo→u, aspirated
 * consonants lose their h (chh/dh/bh), doubled letters collapse, a plural
 * s is dropped and a final y or e reads as i (coffe / coffee, chilly / chilli).
 */
export function foldSpelling(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/ck/g, "k")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/([bcdgjkpt])h/g, "$1")
    .replace(/([a-z])\1+/g, "$1")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.length > 3
        ? word.replace(/(?<!s)s$/, "").replace(/[ye]$/, "i")
        : word,
    )
    .join(" ");
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      row.push(value);
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/** How well one folded name matches the folded query (0 = not at all). */
function scoreName(name: string, query: string): number {
  if (!query) return 0;
  if (name === query) return 120;
  if (name.startsWith(query)) return 100;
  const words = name.split(" ");
  if (words.some((w) => w.startsWith(query))) return 85;
  if (name.includes(query)) return 70;

  // Every typed word must match a word in the name, allowing typos.
  const typed = query.split(" ");
  let total = 0;
  for (const part of typed) {
    let best = 0;
    for (const word of words) {
      if (word.startsWith(part)) {
        best = Math.max(best, 1);
        continue;
      }
      const allowed = part.length >= 8 ? 2 : part.length >= 5 ? 1 : 0;
      // Typos rarely change the first letter; requiring it cuts noise.
      if (!allowed || word[0] !== part[0]) continue;
      // Compare against the same-length start of the word, so a half-typed
      // misspelling ("panir tik") still counts.
      const head = word.slice(0, Math.max(part.length, Math.min(word.length, part.length + 1)));
      if (editDistance(part, head, allowed) <= allowed) best = Math.max(best, 0.8);
      else if (editDistance(part, word, allowed) <= allowed) best = Math.max(best, 0.8);
    }
    if (!best) return 0;
    total += best;
  }
  return Math.round(55 * (total / typed.length));
}

type Folded<T> = { item: T; names: string[] };

let foldedDishes: Folded<CatalogDish>[] | null = null;
let foldedCategories: Folded<CatalogCategory>[] | null = null;

function dishIndex(): Folded<CatalogDish>[] {
  foldedDishes ??= CATALOG_DISHES.map((dish) => ({
    item: dish,
    names: [dish.name, ...dish.aliases].map(foldSpelling),
  }));
  return foldedDishes;
}

function categoryIndex(): Folded<CatalogCategory>[] {
  foldedCategories ??= CATALOG_CATEGORIES.map((category) => ({
    item: category,
    names: [category.name, ...category.aliases].map(foldSpelling),
  }));
  return foldedCategories;
}

function bestScore(names: string[], query: string): number {
  // The real name counts a little more than an alias.
  return names.reduce(
    (best, name, i) => Math.max(best, scoreName(name, query) - (i === 0 ? 0 : 3)),
    0,
  );
}

export function searchDishes(
  query: string,
  options: { region?: Region | null; limit?: number; exclude?: Set<string> } = {},
): CatalogDish[] {
  const folded = foldSpelling(query);
  if (folded.length < 2) return [];
  const { region, limit = 6, exclude } = options;
  return dishIndex()
    .map(({ item, names }) => {
      let score = bestScore(names, folded);
      if (score && region && item.regions.includes(region)) score += 6;
      return { item, score };
    })
    .filter(({ item, score }) => score > 0 && !exclude?.has(foldSpelling(item.name)))
    .sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length)
    .slice(0, limit)
    .map(({ item }) => item);
}

export function searchCategories(query: string, limit = 6): CatalogCategory[] {
  const folded = foldSpelling(query);
  if (folded.length < 2) return [];
  return categoryIndex()
    .map(({ item, names }) => ({ item, score: bestScore(names, folded) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item }) => item);
}

/** The catalogue section an owner's own category corresponds to, if any. */
export function matchCatalogCategory(name: string): CatalogCategory | null {
  const folded = foldSpelling(name);
  if (!folded) return null;
  const exact = categoryIndex().find(({ names }) => names.includes(folded));
  if (exact) return exact.item;
  return searchCategories(name, 1)[0] ?? null;
}

/** Dishes of one catalogue section, the restaurant's region first. */
export function dishesInCategory(categoryId: string, region?: Region | null): CatalogDish[] {
  const list = CATALOG_DISHES.filter((dish) => dish.categoryId === categoryId);
  if (!region) return list;
  return [...list].sort(
    (a, b) => Number(b.regions.includes(region)) - Number(a.regions.includes(region)),
  );
}

const REGION_WORDS: Record<Region, string[]> = {
  north: [
    "delhi", "noida", "gurgaon", "gurugram", "faridabad", "ghaziabad", "punjab", "amritsar",
    "ludhiana", "jalandhar", "chandigarh", "haryana", "himachal", "shimla", "manali", "jammu",
    "kashmir", "srinagar", "uttarakhand", "dehradun", "rishikesh", "haridwar", "uttar pradesh",
    "lucknow", "kanpur", "agra", "varanasi", "banaras", "prayagraj", "allahabad", "meerut",
    "rajasthan", "jaipur", "jodhpur", "udaipur", "ajmer", "kota", "bikaner", "madhya pradesh",
    "bhopal", "indore", "gwalior", "jabalpur", "bihar", "patna",
  ],
  south: [
    "tamil nadu", "chennai", "madras", "coimbatore", "madurai", "trichy", "karnataka",
    "bengaluru", "bangalore", "mysuru", "mysore", "mangalore", "mangaluru", "hubli", "kerala",
    "kochi", "cochin", "trivandrum", "thiruvananthapuram", "kozhikode", "calicut", "andhra",
    "telangana", "hyderabad", "secunderabad", "vijayawada", "visakhapatnam", "vizag", "tirupati",
    "warangal", "puducherry", "pondicherry",
  ],
  west: [
    "maharashtra", "mumbai", "bombay", "pune", "nagpur", "nashik", "thane", "navi mumbai",
    "aurangabad", "kolhapur", "goa", "panaji", "gujarat", "ahmedabad", "surat", "vadodara",
    "baroda", "rajkot",
  ],
  east: [
    "west bengal", "kolkata", "calcutta", "howrah", "siliguri", "odisha", "orissa",
    "bhubaneswar", "cuttack", "puri", "assam", "guwahati", "jharkhand", "ranchi", "jamshedpur",
    "sikkim", "gangtok", "meghalaya", "shillong", "tripura", "manipur", "nagaland", "mizoram",
  ],
};

/** Best guess at the restaurant's region from its address. */
export function regionFromAddress(address?: string | null): Region | null {
  const text = ` ${(address ?? "").toLowerCase().replace(/[^a-z]+/g, " ")} `;
  if (!text.trim()) return null;
  for (const region of Object.keys(REGION_WORDS) as Region[]) {
    if (REGION_WORDS[region].some((word) => text.includes(` ${word} `))) return region;
  }
  return null;
}
