/**
 * Row → app type mappers. They take the camelCase record from `fromRow()` and
 * are shared by the browser and the server (API routes).
 */
import { extraOf } from "@/lib/menu/areas";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { parseGoogleReviewUrl } from "@/lib/menu/google-review";
import { ownerText } from "@/lib/restaurant/placeholders";
import {
  CATEGORY_FIELDS,
  ITEM_FIELDS,
  RESTAURANT_FIELDS,
  baseLanguageOf,
  parseLanguageList,
  parseTranslations,
} from "@/lib/i18n/content";
import { MAX_ADDONS, MAX_VARIANTS, parseChoices } from "@/lib/menu/choices";
import { parseVideoUrl } from "@/lib/menu/video";
import { parseAutoThemes, parseMutedOccasions } from "@/lib/menu/occasions";
import { safeImageUrl } from "@/lib/menu/image-url";
import { slugify } from "@/lib/utils/string";
import { DEFAULT_ORDER_GEO_RADIUS_METERS } from "@/constants/orders";
import { detectPreset, normalizeModules } from "@/constants/modules";
import { effectiveModules, parseAddOns } from "@/constants/plan";
import { fromRow, isoOrEmpty } from "@/lib/supabase/rows";
import type {
  AccountStatus,
  Category,
  ChannelInfo,
  GuestOrderView,
  MenuItemRecord,
  MenuThemeId,
  OrderGuestLocation,
  OrderLineItem,
  OrderStatus,
  OrderStatusEvent,
  OwnerModules,
  OwnerOrderView,
  Restaurant,
  RestaurantApprovalStatus,
  RestaurantLocation,
  RestaurantStatus,
  RestaurantTable,
  UserProfile,
  UserRole,
} from "@/types";

type Data = Record<string, unknown>;

const optionalIso = (v: unknown) => (v ? isoOrEmpty(v) : undefined);

export function mapUserRow(row: unknown): UserProfile {
  const data: Data = fromRow(row);
  const addOns = parseAddOns(data.addOns);
  // A trial that ended counts as off here too, before the plan page tidies up.
  const modules = effectiveModules(
    normalizeModules(data.modules as Partial<OwnerModules> | undefined),
    addOns,
  );
  return {
    uid: String(data.uid ?? ""),
    email: String(data.email ?? ""),
    displayName: String(data.displayName ?? ""),
    role: (data.role as UserRole | undefined) ?? "owner",
    accountStatus: (data.accountStatus as AccountStatus | undefined) ?? "active",
    modules,
    modulePreset: detectPreset(modules),
    addOns,
    modulesUpdatedAt: optionalIso(data.modulesUpdatedAt),
    modulesUpdatedBy: data.modulesUpdatedBy
      ? String(data.modulesUpdatedBy)
      : undefined,
    approvedAt: optionalIso(data.approvedAt),
    approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
    suspendedAt: optionalIso(data.suspendedAt),
    suspendedBy: data.suspendedBy ? String(data.suspendedBy) : undefined,
    suspendReason: data.suspendReason ? String(data.suspendReason) : undefined,
    createdAt: isoOrEmpty(data.createdAt),
    updatedAt: isoOrEmpty(data.updatedAt),
  };
}

function mapTables(raw: unknown): RestaurantTable[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Data;
      const id = String(row.id ?? "");
      const label = String(row.label ?? "").trim();
      if (!id || !label) return null;
      const area = String(row.area ?? "").trim();
      const extra = extraOf({ area, extra: Number(row.extra ?? 0) });
      return { id, label, isActive: row.isActive !== false, ...(area ? { area } : {}), ...(extra ? { extra } : {}) };
    })
    .filter((t): t is RestaurantTable => t !== null);
}

function mapLocation(raw: unknown): RestaurantLocation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Data;
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return { lat, lng };
}

export function mapRestaurantRow(row: unknown): Restaurant {
  const data: Data = fromRow(row);
  const taxRate = Number(data.taxRate);
  return {
    id: String(data.id ?? ""),
    ownerId: String(data.ownerId ?? ""),
    name: String(data.name ?? ""),
    slug: slugify(String(data.slug ?? "")) || String(data.slug ?? ""),
    tagline: ownerText(data.tagline),
    description: ownerText(data.description),
    logoUrl: safeImageUrl(data.logoUrl),
    coverUrl: safeImageUrl(data.coverUrl),
    address: ownerText(data.address),
    phone: ownerText(data.phone),
    whatsapp: normalizeWhatsApp(data.whatsapp) ?? undefined,
    googleReviewUrl: parseGoogleReviewUrl(data.googleReviewUrl) ?? undefined,
    timing: data.timing ? String(data.timing) : undefined,
    currency: String(data.currency ?? "₹"),
    gstin: data.gstin ? String(data.gstin) : undefined,
    fssai: data.fssai ? String(data.fssai) : undefined,
    upiId: data.upiId ? String(data.upiId) : undefined,
    taxRate:
      data.taxRate !== undefined && Number.isFinite(taxRate)
        ? taxRate
        : undefined,
    theme: (data.theme as MenuThemeId) ?? "dark",
    menuView: data.menuView === "compact" ? "compact" : "full",
    autoThemes: parseAutoThemes(data.autoThemes),
    mutedOccasions: parseMutedOccasions(data.mutedOccasions),
    status: (data.status as RestaurantStatus) ?? "draft",
    menuPublicEnabled: data.menuPublicEnabled !== false,
    approvalStatus:
      (data.approvalStatus as RestaurantApprovalStatus | undefined) ??
      "approved",
    location: mapLocation(data.location),
    orderGeoRadiusMeters:
      typeof data.orderGeoRadiusMeters === "number"
        ? data.orderGeoRadiusMeters
        : DEFAULT_ORDER_GEO_RADIUS_METERS,
    requireGuestGps: data.requireGuestGps !== false,
    orderingEnabled: Boolean(data.orderingEnabled),
    tables: mapTables(data.tables),
    baseLanguage: baseLanguageOf(data.baseLanguage),
    menuLanguages: parseLanguageList(data.menuLanguages),
    menuFrom: data.menuFrom ? String(data.menuFrom) : undefined,
    canShareMenu: Boolean(row && typeof row === "object" && "menu_from" in row),
    i18n: parseTranslations(data.i18n, RESTAURANT_FIELDS),
    createdAt: isoOrEmpty(data.createdAt),
    updatedAt: isoOrEmpty(data.updatedAt),
  };
}

export function mapCategoryRow(row: unknown): Category {
  const data: Data = fromRow(row);
  return {
    id: String(data.id ?? ""),
    restaurantId: String(data.restaurantId ?? ""),
    name: String(data.name ?? ""),
    icon: data.icon ? String(data.icon) : undefined,
    description: data.description ? String(data.description) : undefined,
    sortOrder: Number(data.sortOrder ?? 0),
    isVisible: data.isVisible !== false,
    sharedId: data.sharedId ? String(data.sharedId) : undefined,
    i18n: parseTranslations(data.i18n, CATEGORY_FIELDS),
    createdAt: isoOrEmpty(data.createdAt),
    updatedAt: isoOrEmpty(data.updatedAt),
  };
}

export function mapMenuItemRow(row: unknown): MenuItemRecord {
  const data: Data = fromRow(row);
  return {
    id: String(data.id ?? ""),
    restaurantId: String(data.restaurantId ?? ""),
    categoryId: String(data.categoryId ?? ""),
    sharedId: data.sharedId ? String(data.sharedId) : undefined,
    sharedPrices: data.sharedPrices as Record<string, number> | undefined,
    name: String(data.name ?? ""),
    description: data.description ? String(data.description) : undefined,
    price: Number(data.price ?? 0),
    imageUrl: safeImageUrl(data.imageUrl),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    badge: data.badge ? String(data.badge) : undefined,
    isAvailable: data.isAvailable !== false,
    sortOrder: Number(data.sortOrder ?? 0),
    variants: parseChoices(data.variants, MAX_VARIANTS),
    addons: parseChoices(data.addons, MAX_ADDONS),
    videoUrl: parseVideoUrl(data.videoUrl)?.url,
    i18n: parseTranslations(data.i18n, ITEM_FIELDS, true),
    createdAt: isoOrEmpty(data.createdAt),
    updatedAt: isoOrEmpty(data.updatedAt),
  };
}

export function mapOwnerOrderRow(row: unknown): OwnerOrderView {
  const data: Data = fromRow(row);
  return {
    id: String(data.id ?? ""),
    restaurantId: String(data.restaurantId ?? ""),
    shortCode: String(data.shortCode ?? ""),
    tableId: String(data.tableId ?? ""),
    tableLabel: String(data.tableLabel ?? ""),
    items: (data.items as OrderLineItem[]) ?? [],
    currency: String(data.currency ?? "₹"),
    total: Number(data.total ?? 0),
    status: data.status as OrderStatus,
    guestNote: data.guestNote ? String(data.guestNote) : undefined,
    ownerNote: data.ownerNote ? String(data.ownerNote) : undefined,
    guestLocation: (data.guestLocation as OrderGuestLocation) || undefined,
    source: data.source === "staff" || data.source === "app" ? data.source : "guest",
    orderType: data.orderType === "takeaway" || data.orderType === "delivery" ? data.orderType : "dine_in",
    customerName: data.customerName ? String(data.customerName) : undefined,
    customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
    channel: data.channel ? String(data.channel) : undefined,
    channelRef: data.channelRef ? String(data.channelRef) : undefined,
    channelInfo: data.source === "app" ? (data.channelInfo as ChannelInfo) : undefined,
    takenBy: data.takenBy ? String(data.takenBy) : undefined,
    billId: data.billId ? String(data.billId) : undefined,
    closedAt: isoOrEmpty(data.closedAt) || undefined,
    closedBy: data.closedBy ? String(data.closedBy) : undefined,
    createdAt: isoOrEmpty(data.createdAt),
    updatedAt: isoOrEmpty(data.updatedAt),
    statusHistory: (data.statusHistory as OrderStatusEvent[]) ?? [],
  };
}

export function mapGuestOrderRow(row: unknown): GuestOrderView {
  const data: Data = fromRow(row);
  return {
    id: String(data.id ?? ""),
    shortCode: String(data.shortCode ?? ""),
    tableLabel: String(data.tableLabel ?? ""),
    items: (data.items as OrderLineItem[]) ?? [],
    currency: String(data.currency ?? "₹"),
    total: Number(data.total ?? 0),
    status: data.status as OrderStatus,
    guestNote: data.guestNote ? String(data.guestNote) : undefined,
    ownerNote: data.ownerNote ? String(data.ownerNote) : undefined,
    createdAt: isoOrEmpty(data.createdAt),
    updatedAt: isoOrEmpty(data.updatedAt),
  };
}
