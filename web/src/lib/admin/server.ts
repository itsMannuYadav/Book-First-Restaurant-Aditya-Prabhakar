import { getServiceClient } from "@/lib/supabase/server";
import {
  mapCategoryRow,
  mapMenuItemRow,
  mapRestaurantRow,
  mapUserRow,
} from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import {
  manualAddOnPatch,
  syncOwnerModules,
} from "@/lib/owner/entitlements-server";
import {
  detectPreset,
  normalizeModules,
  resolveModules,
} from "@/constants/modules";
import { effectiveModules as withNeedsOnly } from "@/constants/plan";
import type {
  AccountStatus,
  AdminOwnerListItem,
  Category,
  MenuItemRecord,
  ModulePreset,
  OwnerModules,
  Restaurant,
  RestaurantApprovalStatus,
  RestaurantStatus,
  UserProfile,
} from "@/types";
import type { MenuThemeId, MenuViewId } from "@/types";
import type { AutoThemes, OccasionId } from "@/lib/menu/occasions";
import { matchDishPhoto } from "@/lib/menu/dish-photos";
import { cachedServerSettings } from "@/lib/platform/server";

/** PostgREST returns at most this many rows per request by default. */
const PAGE = 1000;

/** Reads every row of a table query, page by page. */
async function selectAll(
  build: (from: number, to: number) => PromiseLike<{
    data: unknown[] | null;
    error: { message: string; code?: string } | null;
  }>,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    throwIfError(error);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

async function allUsers(): Promise<UserProfile[]> {
  const db = getServiceClient();
  const rows = await selectAll((from, to) =>
    db.from("users").select("*").order("created_at", { ascending: false }).range(from, to),
  );
  return rows.map(mapUserRow);
}

async function allRestaurants(): Promise<Restaurant[]> {
  const db = getServiceClient();
  const rows = await selectAll((from, to) =>
    db.from("restaurants").select("*").order("created_at", { ascending: true }).range(from, to),
  );
  return rows.map(mapRestaurantRow);
}

export async function adminListOwners(): Promise<UserProfile[]> {
  return (await allUsers())
    .filter((u) => u.role !== "admin")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function adminListPendingOwners(): Promise<UserProfile[]> {
  const owners = await adminListOwners();
  return owners.filter((o) => o.accountStatus === "pending");
}

/** Owners plus a per-owner restaurant summary, for the admin owners table. */
export async function adminListOwnersWithMeta(): Promise<AdminOwnerListItem[]> {
  const [users, restaurants] = await Promise.all([allUsers(), allRestaurants()]);

  const byOwner = new Map<string, Restaurant[]>();
  for (const r of restaurants) {
    const list = byOwner.get(r.ownerId) ?? [];
    list.push(r);
    byOwner.set(r.ownerId, list);
  }

  return users
    .filter((u) => u.role !== "admin")
    .map((owner) => {
      const owned = (byOwner.get(owner.uid) ?? []).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      );
      const first = owned[0];
      return {
        ...owner,
        restaurantCount: owned.length,
        primaryRestaurant: first
          ? {
              id: first.id,
              name: first.name,
              slug: first.slug,
              status: first.status,
            }
          : undefined,
      } satisfies AdminOwnerListItem;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function adminGetOwnerDetail(uid: string): Promise<{
  owner: UserProfile;
  restaurants: Array<Pick<Restaurant, "id" | "name" | "slug" | "status" | "approvalStatus">>;
} | null> {
  const db = getServiceClient();
  const { data: userRow, error } = await db
    .from("users")
    .select("*")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(error);
  if (!userRow) return null;

  const restaurants = await db
    .from("restaurants")
    .select("*")
    .eq("owner_id", uid)
    .order("created_at", { ascending: true });
  throwIfError(restaurants.error);

  return {
    owner: mapUserRow(userRow),
    restaurants: (restaurants.data ?? []).map((row) => {
      const r = mapRestaurantRow(row);
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        status: r.status,
        approvalStatus: r.approvalStatus,
      };
    }),
  };
}

export async function adminPatchOwner(
  uid: string,
  patch: {
    accountStatus?: AccountStatus;
    suspendReason?: string;
    preset?: ModulePreset;
    modules?: Partial<OwnerModules>;
    actorEmail: string;
  },
): Promise<UserProfile> {
  const db = getServiceClient();
  const { data: currentRow, error: readError } = await db
    .from("users")
    .select("*")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(readError);
  if (!currentRow) throw new Error("Owner not found.");

  const current = mapUserRow(currentRow);
  const timestamp = nowIso();
  const next: Record<string, unknown> = {
    updated_at: timestamp,
  };

  const wantsModuleChange =
    patch.preset !== undefined || patch.modules !== undefined;
  const effectiveModules = wantsModuleChange
    ? resolveModules({ preset: patch.preset, modules: patch.modules })
    : normalizeModules(current.modules);
  const effectivePreset = detectPreset(effectiveModules);

  if (wantsModuleChange) {
    const addOns = manualAddOnPatch(
      normalizeModules(current.modules),
      effectiveModules,
      current.addOns,
    );
    if (addOns) next.add_ons = addOns;
    next.modules = effectiveModules;
    next.module_preset = effectivePreset;
    next.modules_updated_at = timestamp;
    next.modules_updated_by = patch.actorEmail;
  }

  if (patch.accountStatus) {
    next.account_status = patch.accountStatus;
    if (patch.accountStatus === "active") {
      next.approved_at = timestamp;
      next.approved_by = patch.actorEmail;
      next.suspended_at = null;
      next.suspend_reason = null;
    }
    if (patch.accountStatus === "suspended") {
      next.suspended_at = timestamp;
      next.suspended_by = patch.actorEmail;
      next.suspend_reason = patch.suspendReason?.trim() || "Suspended by admin";
    }
    if (patch.accountStatus === "pending") {
      next.approved_at = null;
      next.approved_by = null;
      next.suspended_at = null;
      next.suspend_reason = null;
    }
  }

  const updated = await db.from("users").update(next).eq("uid", uid);
  throwIfError(updated.error);

  // Keep restaurant approval in sync when approving / rejecting.
  if (patch.accountStatus === "active" || patch.accountStatus === "pending") {
    const { error } = await db
      .from("restaurants")
      .update({
        approval_status: patch.accountStatus === "active" ? "approved" : "pending",
        updated_at: timestamp,
      })
      .eq("owner_id", uid);
    throwIfError(error);
  }

  // Suspension takes live menus offline.
  if (patch.accountStatus === "suspended") {
    const { error } = await db
      .from("restaurants")
      .update({ status: "draft", updated_at: timestamp })
      .eq("owner_id", uid)
      .eq("status", "published");
    throwIfError(error);
  }

  // Push entitlements onto the restaurant mirror whenever they change, or on
  // first approval.
  if (wantsModuleChange || patch.accountStatus === "active") {
    await syncOwnerModules(uid, withNeedsOnly(effectiveModules, {}), effectivePreset, timestamp);
  }

  const { data: after, error: afterError } = await db
    .from("users")
    .select("*")
    .eq("uid", uid)
    .single();
  throwIfError(afterError);
  return mapUserRow(after);
}

export async function adminListRestaurants(search?: string): Promise<
  Array<Restaurant & { ownerEmail?: string }>
> {
  const [restaurants, users] = await Promise.all([allRestaurants(), allUsers()]);
  const emailByUid = new Map(users.map((u) => [u.uid, u.email]));

  let list = restaurants.map((restaurant) => ({
    ...restaurant,
    ownerEmail: emailByUid.get(restaurant.ownerId),
  }));

  const q = search?.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.ownerEmail ?? "").toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q),
    );
  }

  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function adminGetRestaurant(
  id: string,
): Promise<(Restaurant & { ownerEmail?: string }) | null> {
  const db = getServiceClient();
  const { data, error } = await db
    .from("restaurants")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error);
  if (!data) return null;
  const restaurant = mapRestaurantRow(data);
  const { data: owner } = await db
    .from("users")
    .select("email")
    .eq("uid", restaurant.ownerId)
    .maybeSingle();
  return {
    ...restaurant,
    ownerEmail: owner ? String(owner.email ?? "") : undefined,
  };
}

const RESTAURANT_PATCH_COLUMNS: Record<string, string> = {
  name: "name",
  slug: "slug",
  tagline: "tagline",
  description: "description",
  address: "address",
  phone: "phone",
  timing: "timing",
  currency: "currency",
  theme: "theme",
  status: "status",
  approvalStatus: "approval_status",
  orderingEnabled: "ordering_enabled",
  requireGuestGps: "require_guest_gps",
  menuView: "menu_view",
  autoThemes: "auto_themes",
  mutedOccasions: "muted_occasions",
};

export async function adminPatchRestaurant(
  id: string,
  patch: Partial<{
    name: string;
    slug: string;
    tagline: string;
    description: string;
    address: string;
    phone: string;
    timing: string;
    currency: string;
    theme: MenuThemeId;
    status: RestaurantStatus;
    approvalStatus: RestaurantApprovalStatus;
    orderingEnabled: boolean;
    requireGuestGps: boolean;
    menuView: MenuViewId;
    autoThemes: AutoThemes;
    mutedOccasions: OccasionId[];
  }>,
): Promise<Restaurant> {
  const db = getServiceClient();
  const { data, error } = await db
    .from("restaurants")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new Error("Restaurant not found.");

  const current = mapRestaurantRow(data);
  const nextStatus = patch.status ?? current.status;
  const nextApproval = patch.approvalStatus ?? current.approvalStatus;

  if (nextStatus === "published" && nextApproval !== "approved") {
    throw new Error("Approve the restaurant before publishing.");
  }

  const payload: Record<string, unknown> = {
    updated_at: nowIso(),
  };
  for (const [key, value] of Object.entries(patch)) {
    const column = RESTAURANT_PATCH_COLUMNS[key];
    if (column && value !== undefined) payload[column] = value;
  }

  const { data: updated, error: updateError } = await db
    .from("restaurants")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();
  if (updateError?.code === "23505") {
    throw new Error("That menu URL is already taken.");
  }
  throwIfError(updateError);
  return mapRestaurantRow(updated);
}

export async function adminListCategories(
  restaurantId: string,
): Promise<Category[]> {
  const { data, error } = await getServiceClient()
    .from("categories")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("sort_order", { ascending: true });
  throwIfError(error);
  return (data ?? []).map(mapCategoryRow).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function adminListMenuItems(
  restaurantId: string,
): Promise<MenuItemRecord[]> {
  const { data, error } = await getServiceClient()
    .from("menu_items")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("sort_order", { ascending: true });
  throwIfError(error);
  return (data ?? []).map(mapMenuItemRow).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function adminCreateCategory(
  restaurantId: string,
  input: {
    name: string;
    icon?: string;
    description?: string;
    isVisible?: boolean;
  },
): Promise<Category> {
  const existing = await adminListCategories(restaurantId);
  const timestamp = nowIso();
  const { data, error } = await getServiceClient()
    .from("categories")
    .insert({
      restaurant_id: restaurantId,
      name: input.name.trim(),
      icon: input.icon ?? "",
      description: input.description ?? "",
      is_visible: input.isVisible !== false,
      sort_order: existing.length,
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select("*")
    .single();
  throwIfError(error);
  return mapCategoryRow(data);
}

export async function adminUpdateCategory(
  id: string,
  input: {
    name: string;
    icon?: string;
    description?: string;
    isVisible?: boolean;
  },
): Promise<void> {
  const { data, error } = await getServiceClient()
    .from("categories")
    .update({
      name: input.name.trim(),
      icon: input.icon ?? "",
      description: input.description ?? "",
      is_visible: input.isVisible !== false,
      updated_at: nowIso(),
    })
    .eq("id", id)
    .select("id");
  throwIfError(error);
  if (!data?.length) throw new Error("Category not found.");
}

export async function adminDeleteCategory(id: string): Promise<void> {
  const { error } = await getServiceClient().from("categories").delete().eq("id", id);
  throwIfError(error);
}

export async function adminCreateMenuItem(
  restaurantId: string,
  input: {
    categoryId: string;
    name: string;
    description?: string;
    price: number;
    badge?: string;
    tags?: string[];
    isAvailable?: boolean;
    /** Left out: we choose for a new dish and keep what a saved one has. */
    imageUrl?: string;
  },
): Promise<MenuItemRecord> {
  const existing = await adminListMenuItems(restaurantId);
  const timestamp = nowIso();
  const { data, error } = await getServiceClient()
    .from("menu_items")
    .insert({
      restaurant_id: restaurantId,
      category_id: input.categoryId,
      name: input.name.trim(),
      description: input.description ?? "",
      price: Number(input.price),
      image_url:
        input.imageUrl ?? matchDishPhoto(input.name, input.tags, await cachedServerSettings())?.url ?? "",
      tags: input.tags ?? [],
      badge: input.badge ?? "",
      is_available: input.isAvailable !== false,
      sort_order: existing.length,
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select("*")
    .single();
  throwIfError(error);
  return mapMenuItemRow(data);
}

export async function adminUpdateMenuItem(
  id: string,
  input: {
    categoryId: string;
    name: string;
    description?: string;
    price: number;
    badge?: string;
    tags?: string[];
    isAvailable?: boolean;
    /** Left out: we choose for a new dish and keep what a saved one has. */
    imageUrl?: string;
  },
): Promise<void> {
  const { data, error } = await getServiceClient()
    .from("menu_items")
    .update({
      category_id: input.categoryId,
      name: input.name.trim(),
      description: input.description ?? "",
      price: Number(input.price),
      tags: input.tags ?? [],
      badge: input.badge ?? "",
      is_available: input.isAvailable !== false,
      ...(input.imageUrl === undefined ? {} : { image_url: input.imageUrl }),
      updated_at: nowIso(),
    })
    .eq("id", id)
    .select("id");
  throwIfError(error);
  if (!data?.length) throw new Error("Menu item not found.");
}

export async function adminDeleteMenuItem(id: string): Promise<void> {
  const { error } = await getServiceClient().from("menu_items").delete().eq("id", id);
  throwIfError(error);
}

export async function adminOverviewStats() {
  const [owners, restaurants] = await Promise.all([
    adminListOwners(),
    adminListRestaurants(),
  ]);
  const ownersByPreset: Record<ModulePreset, number> = {
    core: owners.filter((o) => o.modulePreset === "core").length,
    menu_only: owners.filter((o) => o.modulePreset === "menu_only").length,
    billing_only: owners.filter((o) => o.modulePreset === "billing_only").length,
    full: owners.filter((o) => o.modulePreset === "full").length,
    custom: owners.filter((o) => o.modulePreset === "custom").length,
  };

  return {
    pendingApprovals: owners.filter((o) => o.accountStatus === "pending").length,
    suspendedOwners: owners.filter((o) => o.accountStatus === "suspended").length,
    totalOwners: owners.length,
    totalRestaurants: restaurants.length,
    publishedRestaurants: restaurants.filter((r) => r.status === "published")
      .length,
    ownersByPreset,
    billingOwners: owners.filter((o) => o.modules.billing).length,
    recentRestaurants: restaurants.slice(0, 8),
  };
}
