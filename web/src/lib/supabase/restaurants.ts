import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabase } from "@/lib/supabase/require";
import { mapRestaurantRow, mapUserRow } from "@/lib/supabase/mappers";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso, slugify, uniqueSlug } from "@/lib/utils/string";
import { formatHours, DEFAULT_HOURS } from "@/lib/utils/hours";
import { seedStarterMenuWith } from "@/lib/supabase/seed-menu";
import { DEFAULT_ORDER_GEO_RADIUS_METERS } from "@/constants/orders";
import { DEFAULT_TAX_RATE } from "@/constants/billing";
import type {
  Restaurant,
  RestaurantApprovalStatus,
  RestaurantStatus,
  RestaurantTable,
} from "@/types";
import type { MenuThemeId, MenuViewId } from "@/types";
import type { AutoThemes, OccasionId } from "@/lib/menu/occasions";
import type { RestaurantInput } from "@/lib/validators/forms";

export type CreateRestaurantInput = {
  ownerId: string;
  name: string;
  approvalStatus?: RestaurantApprovalStatus;
  /** Mirror of the owner's `menu` module. Defaults to enabled. */
  menuPublicEnabled?: boolean;
};

export async function isSlugAvailableWith(
  db: SupabaseClient,
  slug: string,
  excludeRestaurantId?: string,
): Promise<boolean> {
  const normalized = slugify(slug);
  if (!normalized) return false;
  const { data, error } = await db
    .from("restaurants")
    .select("id")
    .eq("slug", normalized)
    .limit(1);
  throwIfError(error);
  const row = (data ?? [])[0] as { id: string } | undefined;
  if (!row) return true;
  return row.id === excludeRestaurantId;
}

export async function isSlugAvailable(
  slug: string,
  excludeRestaurantId?: string,
): Promise<boolean> {
  return isSlugAvailableWith(requireSupabase(), slug, excludeRestaurantId);
}

/**
 * Creates the owner's restaurant (+ starter menu) with the given client.
 * It takes the owner's id as its own, so when two sign-in requests arrive
 * together the database refuses the second and both get the same restaurant.
 */
export async function createRestaurantWith(
  db: SupabaseClient,
  input: CreateRestaurantInput,
): Promise<Restaurant> {
  const id = input.ownerId;
  const timestamp = nowIso();

  const base = slugify(input.name) || "restaurant";
  let slug = uniqueSlug(input.name, id);
  try {
    if (await isSlugAvailableWith(db, base)) {
      slug = base;
    } else if (!(await isSlugAvailableWith(db, slug))) {
      slug = uniqueSlug(input.name, `${id.slice(9)}${Date.now().toString(36)}`);
    }
  } catch {
    slug = uniqueSlug(input.name, id);
  }

  const row = {
    id,
    owner_id: input.ownerId,
    name: input.name,
    slug,
    // Left empty for the owner to fill in: sample text here ended up on
    // live guest menus whenever an owner skipped the form.
    tagline: "",
    description: "",
    logo_url: "",
    cover_url: "",
    address: "",
    phone: "",
    timing: formatHours(DEFAULT_HOURS),
    currency: "₹",
    gstin: "",
    tax_rate: DEFAULT_TAX_RATE,
    theme: "rustic" as MenuThemeId,
    status: "draft" as RestaurantStatus,
    menu_public_enabled: input.menuPublicEnabled ?? true,
    approval_status: input.approvalStatus ?? "pending",
    location: null,
    order_geo_radius_meters: DEFAULT_ORDER_GEO_RADIUS_METERS,
    require_guest_gps: true,
    ordering_enabled: false,
    tables: [] as RestaurantTable[],
    created_at: timestamp,
    updated_at: timestamp,
  };

  const { data, error } = await db.from("restaurants").insert(row).select().single();
  if (error?.code === "23505") {
    const existing = await getRestaurantByOwnerIdWith(db, input.ownerId);
    if (existing) return existing;
  }
  throwIfError(error);
  const restaurant = mapRestaurantRow(data);

  try {
    await seedStarterMenuWith(db, restaurant.id);
  } catch {
    // Seeding is best-effort; owner can still add categories manually.
  }

  return restaurant;
}

export async function createRestaurant(
  input: CreateRestaurantInput,
): Promise<Restaurant> {
  return createRestaurantWith(requireSupabase(), input);
}

export async function getRestaurantByOwnerIdWith(
  db: SupabaseClient,
  ownerId: string,
): Promise<Restaurant | null> {
  const { data, error } = await db
    .from("restaurants")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true })
    .limit(1);
  throwIfError(error);
  const row = (data ?? [])[0];
  return row ? mapRestaurantRow(row) : null;
}

/** Every branch of an owner, first one first. */
export async function listRestaurantsByOwnerId(ownerId: string): Promise<Restaurant[]> {
  const { data, error } = await requireSupabase()
    .from("restaurants")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true });
  throwIfError(error);
  return (data ?? []).map(mapRestaurantRow);
}

export async function getRestaurantById(
  id: string,
): Promise<Restaurant | null> {
  const { data, error } = await requireSupabase()
    .from("restaurants")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error);
  return data ? mapRestaurantRow(data) : null;
}

export async function getRestaurantBySlug(
  slug: string,
): Promise<Restaurant | null> {
  const normalized = slugify(slug) || slug;
  const { data, error } = await requireSupabase()
    .from("restaurants")
    .select("*")
    .eq("slug", normalized)
    .limit(1);
  throwIfError(error);
  const row = (data ?? [])[0];
  return row ? mapRestaurantRow(row) : null;
}

/** Fix slugs that aren't in canonical lowercase-hyphen form. */
export async function normalizeRestaurantSlug(
  restaurant: Restaurant,
): Promise<Restaurant> {
  const normalized = slugify(restaurant.slug);
  if (!normalized || normalized === restaurant.slug) {
    return { ...restaurant, slug: normalized || restaurant.slug };
  }

  try {
    const available = await isSlugAvailable(normalized, restaurant.id);
    const nextSlug = available
      ? normalized
      : uniqueSlug(restaurant.name, restaurant.id);
    const { error } = await requireSupabase()
      .from("restaurants")
      .update({ slug: nextSlug, updated_at: nowIso() })
      .eq("id", restaurant.id);
    throwIfError(error);
    return { ...restaurant, slug: nextSlug };
  } catch {
    return { ...restaurant, slug: normalized };
  }
}

export async function updateRestaurant(
  id: string,
  input: RestaurantInput,
): Promise<void> {
  const db = requireSupabase();
  const slug = slugify(input.slug);

  if (!slug) {
    throw new Error("Menu URL must use lowercase letters, numbers, and hyphens.");
  }

  const current = await getRestaurantById(id);
  if (!current) {
    throw new Error("Restaurant not found. Please refresh and try again.");
  }

  if (input.status === "published" && current.status !== "published") {
    const { data: ownerRow } = await db
      .from("users")
      .select("*")
      .eq("uid", current.ownerId)
      .maybeSingle();
    const accountStatus = ownerRow ? mapUserRow(ownerRow).accountStatus : "active";
    if (
      !canPublish({ accountStatus, approvalStatus: current.approvalStatus })
    ) {
      throw new Error(
        "This restaurant is waiting for team approval before it can be published.",
      );
    }
  }

  // Only check uniqueness when the slug actually changes.
  if (slug !== current.slug) {
    const available = await isSlugAvailable(slug, id).catch(() => true);
    if (!available) {
      throw new Error(
        "That menu URL is already taken. Try another like my-cafe or spice-house.",
      );
    }
  }

  const hasLocation = Boolean(input.location);
  const hasActiveTables = input.tables.some((t) => t.isActive);
  const requireGuestGps = input.requireGuestGps !== false;
  const orderingEnabled =
    Boolean(input.orderingEnabled) &&
    hasActiveTables &&
    (!requireGuestGps || hasLocation);

  const fssai = input.fssai?.trim() ?? "";
  const fssaiChanged = fssai !== (current.fssai ?? "");

  const result = await db
    .from("restaurants")
    .update({
      name: input.name.trim(),
      slug,
      tagline: input.tagline?.trim() ?? "",
      description: input.description?.trim() ?? "",
      logo_url: input.logoUrl?.trim() ?? "",
      address: input.address?.trim() ?? "",
      phone: input.phone?.trim() ?? "",
      whatsapp: input.whatsapp ?? "",
      google_review_url: input.googleReviewUrl ?? "",
      timing: input.timing?.trim() ?? "",
      currency: input.currency.trim() || "₹",
      gstin: input.gstin?.trim().toUpperCase() ?? "",
      // Sent only when changed: the rest must still save where its SQL hasn't run.
      ...(fssaiChanged ? { fssai } : {}),
      upi_id: input.upiId?.trim() ?? "",
      tax_rate:
        typeof input.taxRate === "number" && Number.isFinite(input.taxRate)
          ? input.taxRate
          : DEFAULT_TAX_RATE,
      theme: input.theme,
      status: input.status,
      location: input.location ?? null,
      order_geo_radius_meters: input.orderGeoRadiusMeters,
      require_guest_gps: requireGuestGps,
      ordering_enabled: orderingEnabled,
      tables: input.tables,
      updated_at: nowIso(),
    })
    .eq("id", id)
    .select("id");
  if (fssaiChanged && result.error?.code === "PGRST204") {
    throw new Error("The FSSAI number can’t be saved yet. Clear it to save your other changes, and add it later.");
  }
  expectAffected(result);
}

export async function updateRestaurantTheme(
  id: string,
  theme: MenuThemeId,
): Promise<void> {
  const result = await requireSupabase()
    .from("restaurants")
    .update({ theme, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

export async function updateRestaurantMenuView(
  id: string,
  menuView: MenuViewId,
): Promise<void> {
  const result = await requireSupabase()
    .from("restaurants")
    .update({ menu_view: menuView, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

export async function updateRestaurantAutoThemes(
  id: string,
  autoThemes: AutoThemes,
  mutedOccasions: OccasionId[],
): Promise<void> {
  const result = await requireSupabase()
    .from("restaurants")
    .update({ auto_themes: autoThemes, muted_occasions: mutedOccasions, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

/** Adds "Table 1" … "Table n", continuing after the ones already there. */
export async function addRestaurantTables(restaurant: Restaurant, count: number, word: string): Promise<void> {
  const start = restaurant.tables.length;
  const tables: RestaurantTable[] = [
    ...restaurant.tables,
    ...Array.from({ length: count }, (_, i) => ({
      id: crypto.randomUUID().slice(0, 12),
      label: `${word} ${start + i + 1}`,
      isActive: true,
    })),
  ];
  const result = await requireSupabase()
    .from("restaurants")
    .update({ tables, updated_at: nowIso() })
    .eq("id", restaurant.id)
    .select("id");
  expectAffected(result);
}

/** One tap from draft to live. The database still refuses unapproved accounts. */
export async function publishRestaurant(id: string): Promise<void> {
  const result = await requireSupabase()
    .from("restaurants")
    .update({ status: "published", updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

export async function updateRestaurantLogo(
  id: string,
  logoUrl: string,
): Promise<void> {
  const result = await requireSupabase()
    .from("restaurants")
    .update({ logo_url: logoUrl.trim(), updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

function canPublish(input: {
  accountStatus: string;
  approvalStatus: string;
}): boolean {
  return input.accountStatus === "active" && input.approvalStatus === "approved";
}
