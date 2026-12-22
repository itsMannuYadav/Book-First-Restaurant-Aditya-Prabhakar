import type { User } from "@supabase/supabase-js";
import { isAdminEmail } from "@/lib/admin/emails";
import { getServiceClient } from "@/lib/supabase/server";
import { mapUserRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import {
  createRestaurantWith,
  getRestaurantByOwnerIdWith,
} from "@/lib/supabase/restaurants";
import { seedStarterMenuWith } from "@/lib/supabase/seed-menu";
import { toAppUser } from "@/lib/supabase/auth";
import { cachedServerSettings } from "@/lib/platform/server";
import { nowIso } from "@/lib/utils/string";
import { FREE_MODULES, FREE_PRESET } from "@/constants/modules";
import type { UserProfile } from "@/types";

async function getProfileRow(uid: string): Promise<UserProfile | null> {
  const { data, error } = await getServiceClient()
    .from("users")
    .select("*")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(error);
  return data ? mapUserRow(data) : null;
}

async function ensureAdminProfile(user: User): Promise<UserProfile> {
  const db = getServiceClient();
  const email = user.email ?? "";
  const existing = await getProfileRow(user.id);
  const timestamp = nowIso();

  if (!existing) {
    const { error } = await db.from("users").upsert(
      {
        uid: user.id,
        email,
        display_name: toAppUser(user).displayName || email.split("@")[0] || "Admin",
        role: "admin",
        account_status: "active",
        approved_at: timestamp,
        approved_by: "system",
        created_at: timestamp,
        updated_at: timestamp,
      },
      { onConflict: "uid", ignoreDuplicates: true },
    );
    throwIfError(error);
  } else if (existing.role !== "admin" || existing.email !== email) {
    const { error } = await db
      .from("users")
      .update({ role: "admin", account_status: "active", email, updated_at: timestamp })
      .eq("uid", user.id);
    throwIfError(error);
  }
  return (await getProfileRow(user.id))!;
}

async function ensureOwnerWorkspace(
  user: User,
  restaurantName?: string,
): Promise<UserProfile> {
  const db = getServiceClient();
  const email = user.email ?? "";
  const existing = await getProfileRow(user.id);
  const isBrandNew = !existing;
  const timestamp = nowIso();
  // The team can let new restaurants go live without waiting for a review.
  const autoApprove = isBrandNew && (await cachedServerSettings()).autoApprove;
  const displayName =
    restaurantName?.trim() ||
    toAppUser(user).displayName ||
    existing?.displayName ||
    email.split("@")[0] ||
    "My Restaurant";

  if (!existing) {
    const { error } = await db.from("users").upsert(
      {
        uid: user.id,
        email,
        display_name: displayName,
        role: "owner",
        account_status: autoApprove ? "active" : "pending",
        ...(autoApprove ? { approved_at: timestamp, approved_by: "auto" } : {}),
        modules: FREE_MODULES,
        module_preset: FREE_PRESET,
        created_at: timestamp,
        updated_at: timestamp,
      },
      { onConflict: "uid", ignoreDuplicates: true },
    );
    throwIfError(error);
  } else {
    const patch: Record<string, unknown> = {};
    if (email && email !== existing.email) patch.email = email;
    if (!existing.displayName && displayName) patch.display_name = displayName;
    if (Object.keys(patch).length > 0) {
      patch.updated_at = timestamp;
      const { error } = await db.from("users").update(patch).eq("uid", user.id);
      throwIfError(error);
    }
  }

  const profile = (await getProfileRow(user.id))!;
  const menuEnabled = profile.modules.menu !== false;

  const restaurant = await getRestaurantByOwnerIdWith(db, user.id);
  if (!restaurant) {
    await createRestaurantWith(db, {
      ownerId: user.id,
      name: displayName,
      approvalStatus:
        profile.accountStatus === "active" && (!isBrandNew || autoApprove) ? "approved" : "pending",
      menuPublicEnabled: menuEnabled,
    });
  } else {
    if (restaurant.menuPublicEnabled !== menuEnabled) {
      const { error } = await db
        .from("restaurants")
        .update({ menu_public_enabled: menuEnabled, updated_at: timestamp })
        .eq("id", restaurant.id);
      if (error) console.error("[bootstrap] menu flag sync failed", error);
    }
    try {
      await seedStarterMenuWith(db, restaurant.id);
    } catch {
      // Ignore seed failures for existing accounts.
    }
  }

  return profile;
}

/** Server-side workspace setup for a freshly signed-in user. Idempotent. */
export async function ensureWorkspaceForUser(
  user: User,
  restaurantName?: string,
): Promise<UserProfile> {
  if (isAdminEmail(user.email)) return ensureAdminProfile(user);
  return ensureOwnerWorkspace(user, restaurantName);
}
