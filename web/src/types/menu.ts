import type { AutoThemes, OccasionId } from "@/lib/menu/occasions";

export type MenuThemeId = "dark" | "rustic" | "minimal" | "savan";

/** How the guest menu opens: full cards with photos, or a one-page list. */
export type MenuViewId = "full" | "compact";

export type DietTag = "veg" | "non-veg" | "vegan" | "gf";

export type DietFilter =
  | "all"
  | "veg"
  | "non-veg"
  | "vegan"
  | "gf"
  | "chef";

/** Translated text for one language. Missing fields fall back to the base text. */
export interface TextTranslation {
  name?: string;
  description?: string;
  tagline?: string;
  badge?: string;
  /** Portion / add-on names keyed by choice id. */
  choices?: Record<string, string>;
  /**
   * Fingerprint of the original text each translation was written for,
   * keyed by field ("name", "choice:<id>", …). When the original changes,
   * the fingerprint no longer matches and the owner is asked to review.
   */
  src?: Record<string, string>;
}

/** Translations keyed by language code (e.g. "hi", "ta"). */
export type Translations = Partial<Record<string, TextTranslation>>;

/**
 * A priced option on a dish. For `variants` (portion / size — guest picks
 * exactly one) `price` is the full price. For `addons` (extras — guest picks
 * any) `price` is added on top.
 */
export interface MenuItemChoice {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  description?: string;
  tags?: DietTag[];
  badge?: string;
  imageUrl?: string;
  isAvailable?: boolean;
  sortOrder?: number;
  variants?: MenuItemChoice[];
  addons?: MenuItemChoice[];
  /** YouTube or Instagram link to a clip of the dish. */
  videoUrl?: string;
  i18n?: Translations;
}

export interface MenuCategory {
  id?: string;
  name: string;
  icon?: string;
  description?: string;
  sortOrder?: number;
  items: MenuItem[];
  i18n?: Translations;
}

export interface PublicMenuTable {
  id: string;
  label: string;
  area?: string;
  extra?: number;
}

export interface RestaurantPublicProfile {
  /** Restaurant id — needed for placing dine-in orders. */
  id?: string;
  name: string;
  slug: string;
  tagline?: string;
  logoUrl?: string;
  coverUrl?: string;
  rating?: string;
  address?: string;
  timing?: string;
  phone?: string;
  /** WhatsApp number, digits with country code. */
  whatsapp?: string;
  /** Google "write a review" link. */
  googleReviewUrl?: string;
  /** UPI ID so guests can pay their order from the phone. */
  upiId?: string;
  currency: string;
  theme: MenuThemeId;
  /** View guests see first. Defaults to "full". */
  menuView?: MenuViewId;
  /** Festival and season looks that switch on by date. Defaults to "all". */
  autoThemes?: AutoThemes;
  /** Festivals this restaurant doesn't want a look for. */
  mutedOccasions?: OccasionId[];
  status?: "draft" | "published" | "archived";
  orderingEnabled?: boolean;
  /** Defaults to true when omitted (legacy restaurants). */
  requireGuestGps?: boolean;
  location?: { lat: number; lng: number };
  orderGeoRadiusMeters?: number;
  tables?: PublicMenuTable[];
  /** Language the owner wrote the menu in. Defaults to "en". */
  baseLanguage?: string;
  /** Extra languages guests can switch to. */
  languages?: string[];
  i18n?: Translations;
}

/** Shape consumed by the public menu experience */
export interface PublicMenuData {
  restaurant: RestaurantPublicProfile;
  categories: MenuCategory[];
}

/** Legacy reference JSON shape (demo data) */
export interface DemoMenuJson {
  restaurant: string;
  tagline?: string;
  theme?: string;
  currency?: string;
  rating?: string;
  address?: string;
  timing?: string;
  languages?: string[];
  i18n?: Translations;
  categories: Array<{
    name: string;
    icon?: string;
    description?: string;
    items: MenuItem[];
    i18n?: Translations;
  }>;
}
