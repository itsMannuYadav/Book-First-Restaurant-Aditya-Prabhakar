import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  limit,
} from "firebase/firestore";
import { requireFirebase } from "@/lib/firebase/require";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { parseGoogleReviewUrl } from "@/lib/menu/google-review";
import { ownerText } from "@/lib/restaurant/placeholders";
import {
  RESTAURANT_FIELDS,
  baseLanguageOf,
  parseLanguageList,
  parseTranslations,
} from "@/lib/i18n/content";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { nowIso, slugify, uniqueSlug } from "@/lib/utils/string";
import { formatHours, DEFAULT_HOURS } from "@/lib/utils/hours";
import { seedStarterMenu } from "@/lib/firebase/seed-menu";
import { DEFAULT_ORDER_GEO_RADIUS_METERS } from "@/constants/orders";
import { DEFAULT_TAX_RATE } from "@/constants/billing";
import type {
  Restaurant,
  RestaurantApprovalStatus,
  RestaurantLocation,
  RestaurantStatus,
  RestaurantTable,
} from "@/types";
import type { MenuThemeId } from "@/types";
import type { RestaurantInput } from "@/lib/validators/forms";

type CreateRestaurantInput = {
  ownerId: string;
  name: string;
  approvalStatus?: RestaurantApprovalStatus;
  /** Mirror of the owner's `menu` module. Defaults to enabled. */
  menuPublicEnabled?: boolean;
};

function mapTables(raw: unknown): RestaurantTable[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const id = String(row.id ?? "");
      const label = String(row.label ?? "").trim();
      if (!id || !label) return null;
      return {
        id,
        label,
        isActive: row.isActive !== false,
      };
    })
    .filter((t): t is RestaurantTable => t !== null);
}

function mapLocation(raw: unknown): RestaurantLocation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Record<string, unknown>;
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return { lat, lng };
}

function mapRestaurant(id: string, data: Record<string, unknown>): Restaurant {
  return {
    id,
    ownerId: String(data.ownerId ?? ""),
    name: String(data.name ?? ""),
    slug: slugify(String(data.slug ?? "")) || String(data.slug ?? ""),
    tagline: ownerText(data.tagline),
    description: ownerText(data.description),
    logoUrl: data.logoUrl ? String(data.logoUrl) : undefined,
    coverUrl: data.coverUrl ? String(data.coverUrl) : undefined,
    address: ownerText(data.address),
    phone: ownerText(data.phone),
    whatsapp: normalizeWhatsApp(data.whatsapp) ?? undefined,
    googleReviewUrl: parseGoogleReviewUrl(data.googleReviewUrl) ?? undefined,
    timing: data.timing ? String(data.timing) : undefined,
    currency: String(data.currency ?? "₹"),
    gstin: data.gstin ? String(data.gstin) : undefined,
    upiId: data.upiId ? String(data.upiId) : undefined,
    taxRate:
      typeof data.taxRate === "number" && Number.isFinite(data.taxRate)
        ? data.taxRate
        : undefined,
    theme: (data.theme as MenuThemeId) ?? "dark",
    status: (data.status as RestaurantStatus) ?? "draft",
    menuPublicEnabled: data.menuPublicEnabled !== false,
    // Legacy restaurants without the field stay operable.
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
    i18n: parseTranslations(data.i18n, RESTAURANT_FIELDS),
    createdAt: String(data.createdAt ?? ""),
    updatedAt: String(data.updatedAt ?? ""),
  };
}

export async function isSlugAvailable(
  slug: string,
  excludeRestaurantId?: string,
): Promise<boolean> {
  const { db } = requireFirebase();
  const normalized = slugify(slug);
  if (!normalized) return false;

  const q = query(
    collection(db, COLLECTIONS.restaurants),
    where("slug", "==", normalized),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return true;
  return snap.docs[0]!.id === excludeRestaurantId;
}

export async function createRestaurant(
  input: CreateRestaurantInput,
): Promise<Restaurant> {
  const { db } = requireFirebase();
  const ref = doc(collection(db, COLLECTIONS.restaurants));
  const timestamp = nowIso();

  const base = slugify(input.name) || "restaurant";
  // Firestore doc ids can contain uppercase — always lowercase the suffix.
  let slug = uniqueSlug(input.name, ref.id);

  try {
    if (await isSlugAvailable(base)) {
      slug = base;
    } else if (!(await isSlugAvailable(slug))) {
      slug = uniqueSlug(input.name, `${ref.id}${Date.now().toString(36)}`);
    }
  } catch {
    slug = uniqueSlug(input.name, ref.id);
  }

  const payload = {
    ownerId: input.ownerId,
    name: input.name,
    slug,
    // Left empty for the owner to fill in: sample text here ended up on
    // live guest menus whenever an owner skipped the form.
    tagline: "",
    description: "",
    logoUrl: "",
    coverUrl: "",
    address: "",
    phone: "",
    timing: formatHours(DEFAULT_HOURS),
    currency: "₹",
    gstin: "",
    taxRate: DEFAULT_TAX_RATE,
    theme: "rustic" as MenuThemeId,
    status: "draft" as RestaurantStatus,
    menuPublicEnabled: input.menuPublicEnabled ?? true,
    approvalStatus: (input.approvalStatus ?? "pending") as RestaurantApprovalStatus,
    location: null,
    orderGeoRadiusMeters: DEFAULT_ORDER_GEO_RADIUS_METERS,
    requireGuestGps: true,
    orderingEnabled: false,
    tables: [] as RestaurantTable[],
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await setDoc(ref, payload);
  const restaurant = mapRestaurant(ref.id, payload as unknown as Record<string, unknown>);

  try {
    await seedStarterMenu(restaurant.id);
  } catch {
    // Seeding is best-effort; owner can still add categories manually.
  }

  return restaurant;
}

export async function getRestaurantByOwnerId(
  ownerId: string,
): Promise<Restaurant | null> {
  const { db } = requireFirebase();
  const q = query(
    collection(db, COLLECTIONS.restaurants),
    where("ownerId", "==", ownerId),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docSnap = snap.docs[0]!;
  return mapRestaurant(docSnap.id, docSnap.data());
}

export async function getRestaurantById(
  id: string,
): Promise<Restaurant | null> {
  const { db } = requireFirebase();
  const snap = await getDoc(doc(db, COLLECTIONS.restaurants, id));
  if (!snap.exists()) return null;
  return mapRestaurant(snap.id, snap.data());
}

export async function getRestaurantBySlug(
  slug: string,
): Promise<Restaurant | null> {
  const { db } = requireFirebase();
  const normalized = slugify(slug);
  const q = query(
    collection(db, COLLECTIONS.restaurants),
    where("slug", "==", normalized),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docSnap = snap.docs[0]!;
  return mapRestaurant(docSnap.id, docSnap.data());
}

/** Fix legacy slugs that included uppercase Firestore id characters. */
export async function normalizeRestaurantSlug(
  restaurant: Restaurant,
): Promise<Restaurant> {
  const normalized = slugify(restaurant.slug);
  if (!normalized || normalized === restaurant.slug) {
    return { ...restaurant, slug: normalized || restaurant.slug };
  }

  const { db } = requireFirebase();
  try {
    const available = await isSlugAvailable(normalized, restaurant.id);
    const nextSlug = available
      ? normalized
      : uniqueSlug(restaurant.name, restaurant.id);

    await updateDoc(doc(db, COLLECTIONS.restaurants, restaurant.id), {
      slug: nextSlug,
      updatedAt: nowIso(),
    });

    return { ...restaurant, slug: nextSlug };
  } catch {
    return { ...restaurant, slug: normalized };
  }
}

export async function updateRestaurant(
  id: string,
  input: RestaurantInput,
): Promise<void> {
  const { db } = requireFirebase();
  const slug = slugify(input.slug);

  if (!slug) {
    throw new Error("Menu URL must use lowercase letters, numbers, and hyphens.");
  }

  const current = await getRestaurantById(id);
  if (!current) {
    throw new Error("Restaurant not found. Please refresh and try again.");
  }

  if (input.status === "published") {
    const { getUserProfile, canPublishRestaurant } = await import(
      "@/lib/firebase/users"
    );
    const owner = await getUserProfile(current.ownerId);
    const accountStatus = owner?.accountStatus ?? "active";
    if (
      !canPublishRestaurant({
        accountStatus,
        approvalStatus: current.approvalStatus,
      })
    ) {
      throw new Error(
        "This restaurant is waiting for team approval before it can be published.",
      );
    }
  }

  // Only check uniqueness when the slug actually changes.
  if (slug !== current.slug) {
    try {
      const available = await isSlugAvailable(slug, id);
      if (!available) {
        throw new Error(
          "That menu URL is already taken. Try another like my-cafe or spice-house.",
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("already taken")) {
        throw err;
      }
      // Fall through — uniqueness check failed due to rules; still attempt save.
    }
  }

  const hasLocation = Boolean(input.location);
  const hasActiveTables = input.tables.some((t) => t.isActive);
  const requireGuestGps = input.requireGuestGps !== false;
  const orderingEnabled =
    Boolean(input.orderingEnabled) &&
    hasActiveTables &&
    (!requireGuestGps || hasLocation);

  await updateDoc(doc(db, COLLECTIONS.restaurants, id), {
    name: input.name.trim(),
    slug,
    tagline: input.tagline?.trim() ?? "",
    description: input.description?.trim() ?? "",
    logoUrl: input.logoUrl?.trim() ?? "",
    address: input.address?.trim() ?? "",
    phone: input.phone?.trim() ?? "",
    whatsapp: input.whatsapp ?? "",
    googleReviewUrl: input.googleReviewUrl ?? "",
    timing: input.timing?.trim() ?? "",
    currency: input.currency.trim() || "₹",
    gstin: input.gstin?.trim().toUpperCase() ?? "",
    upiId: input.upiId?.trim() ?? "",
    taxRate:
      typeof input.taxRate === "number" && Number.isFinite(input.taxRate)
        ? input.taxRate
        : DEFAULT_TAX_RATE,
    theme: input.theme,
    status: input.status,
    location: input.location ?? null,
    orderGeoRadiusMeters: input.orderGeoRadiusMeters,
    requireGuestGps,
    orderingEnabled,
    tables: input.tables,
    updatedAt: nowIso(),
  });
}

export async function updateRestaurantTheme(
  id: string,
  theme: MenuThemeId,
): Promise<void> {
  const { db } = requireFirebase();
  await updateDoc(doc(db, COLLECTIONS.restaurants, id), {
    theme,
    updatedAt: nowIso(),
  });
}

export async function updateRestaurantLogo(
  id: string,
  logoUrl: string,
): Promise<void> {
  const { db } = requireFirebase();
  await updateDoc(doc(db, COLLECTIONS.restaurants, id), {
    logoUrl: logoUrl.trim(),
    updatedAt: nowIso(),
  });
}

/**
 * Keeps the public-page gate on the restaurant doc in step with the owner's
 * `menu` module. No-op when already correct.
 */
export async function syncMenuPublicFlag(
  restaurant: Restaurant,
  menuEnabled: boolean,
): Promise<void> {
  if (restaurant.menuPublicEnabled === menuEnabled) return;
  const { db } = requireFirebase();
  await updateDoc(doc(db, COLLECTIONS.restaurants, restaurant.id), {
    menuPublicEnabled: menuEnabled,
    updatedAt: nowIso(),
  });
}
