export type MenuThemeId = "dark" | "rustic" | "minimal" | "savan";

export type DietTag = "veg" | "non-veg" | "vegan" | "gf";

export type DietFilter =
  | "all"
  | "veg"
  | "non-veg"
  | "vegan"
  | "gf"
  | "chef";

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
}

export interface MenuCategory {
  id?: string;
  name: string;
  icon?: string;
  description?: string;
  sortOrder?: number;
  items: MenuItem[];
}

export interface PublicMenuTable {
  id: string;
  label: string;
}

export interface RestaurantPublicProfile {
  /** Firestore restaurant id — needed for placing dine-in orders. */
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
  currency: string;
  theme: MenuThemeId;
  status?: "draft" | "published" | "archived";
  orderingEnabled?: boolean;
  /** Defaults to true when omitted (legacy restaurants). */
  requireGuestGps?: boolean;
  location?: { lat: number; lng: number };
  orderGeoRadiusMeters?: number;
  tables?: PublicMenuTable[];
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
  categories: Array<{
    name: string;
    icon?: string;
    description?: string;
    items: MenuItem[];
  }>;
}
