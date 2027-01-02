import type { AutoThemes, OccasionId } from "@/lib/menu/occasions";
import type { MenuItemChoice, MenuThemeId, MenuViewId, Translations } from "./menu";

export type RestaurantStatus = "draft" | "published" | "archived";

export type RestaurantApprovalStatus = "pending" | "approved" | "rejected";

export interface RestaurantLocation {
  lat: number;
  lng: number;
}

export interface RestaurantTable {
  id: string;
  label: string;
  isActive: boolean;
  /** Where it stands, e.g. "AC hall". */
  area?: string;
  /** What every price goes up by there, in percent. */
  extra?: number;
}

export interface Restaurant {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  address?: string;
  phone?: string;
  /** WhatsApp number, digits with country code. Empty = no button. */
  whatsapp?: string;
  /** Google "write a review" link. Empty = no review prompt. */
  googleReviewUrl?: string;
  timing?: string;
  currency: string;
  /** GSTIN printed on bills / invoices. */
  gstin?: string;
  /** 14-digit FSSAI licence or registration number, printed on bills. */
  fssai?: string;
  /** UPI ID (VPA) for the pay-by-UPI QR on bills and guest orders. */
  upiId?: string;
  /** Combined GST rate (percent) prefilled on new bills. */
  taxRate?: number;
  theme: MenuThemeId;
  /** View guests see first on the public menu. */
  menuView: MenuViewId;
  /** Festival and season looks that switch on by date. */
  autoThemes: AutoThemes;
  mutedOccasions: OccasionId[];
  status: RestaurantStatus;
  /** Mirror of the owner's `menu` module — gates the public /m page. */
  menuPublicEnabled?: boolean;
  /** Team approval before the venue may go published. */
  approvalStatus: RestaurantApprovalStatus;
  /** Venue pin — required before dine-in ordering can be enabled. */
  location?: RestaurantLocation;
  /** Allowed distance from venue pin (meters). Default 120. */
  orderGeoRadiusMeters: number;
  /**
   * When true (default), guests must be near the venue pin to order.
   * Owners can disable for indoor GPS issues — increases prank-order risk.
   */
  requireGuestGps: boolean;
  /** Master switch for guest Place order. */
  orderingEnabled: boolean;
  /** Owner-defined seats/tables guests must pick from. */
  tables: RestaurantTable[];
  /** Language the menu text is written in (default "en"). */
  baseLanguage?: string;
  /** Extra languages guests can switch the menu to. */
  menuLanguages?: string[];
  /** The branch whose menu this one follows. */
  menuFrom?: string;
  /** False until the database can share a menu between branches. */
  canShareMenu?: boolean;
  i18n?: Translations;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  restaurantId: string;
  name: string;
  icon?: string;
  description?: string;
  sortOrder: number;
  isVisible: boolean;
  /** The main branch's section this one follows. Empty: this branch's own. */
  sharedId?: string;
  i18n?: Translations;
  createdAt: string;
  updatedAt: string;
}

export interface MenuItemRecord {
  id: string;
  /** The main branch's dish this one follows. Empty: this branch's own. */
  sharedId?: string;
  /** The main branch's prices: by choice id, or "" for a dish with one price. */
  sharedPrices?: Record<string, number>;
  restaurantId: string;
  categoryId: string;
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  tags: string[];
  badge?: string;
  isAvailable: boolean;
  sortOrder: number;
  /** Portion / size options; when present the guest must pick one. */
  variants: MenuItemChoice[];
  /** Optional extras added on top of the price. */
  addons: MenuItemChoice[];
  /** YouTube or Instagram link to a clip of the dish. */
  videoUrl?: string;
  i18n?: Translations;
  createdAt: string;
  updatedAt: string;
}
