import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";
import { detectPreset, normalizeModules } from "@/constants/modules";
import type { ModuleKey, ModulePreset, OwnerModules } from "@/types";
import { effectiveModules, parseAddOns } from "@/constants/plan";
import { isStaffRole, staffModules, type StaffRole } from "@/constants/staff";

export type OwnerActor = {
  uid: string;
  email: string;
  modules: OwnerModules;
  preset: ModulePreset;
  /** The restaurant owner this caller acts for (their own uid for owners). */
  accountUid: string;
  /** The team has approved this account (or it was active from the start). */
  approved: boolean;
  /** Set when the caller is a staff member signed in with a PIN. */
  staff?: { restaurantId: string; role: StaffRole; name: string };
};

export class OwnerAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "OwnerAuthError";
    this.status = status;
  }
}

/**
 * A second restaurant works only while the plan covers it. Asked for the later
 * ones alone, so a single restaurant never waits for the answer.
 */
export async function placeOpen(place: { id: unknown; branch_number?: unknown }): Promise<boolean> {
  if (!(Number(place.branch_number) > 1)) return true;
  const { getServiceClient } = await import("@/lib/supabase/server");
  const { data, error } = await getServiceClient().rpc("place_open", { rid: String(place.id) });
  if (error) console.error("[place open]", error.message);
  return error ? true : data === true;
}

/** An owner's account as it stands this second: ended trials count as off. */
export async function loadAccount(uid: string) {
  const { getServiceClient } = await import("@/lib/supabase/server");
  const { data, error } = await getServiceClient()
    .from("users")
    .select("modules, add_ons, account_status")
    .eq("uid", uid)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const status = String(data?.account_status ?? "active");
  return {
    suspended: status === "suspended",
    approved: status === "active",
    modules: effectiveModules(
      normalizeModules(data?.modules as Partial<OwnerModules> | null | undefined),
      parseAddOns(data?.add_ons),
    ),
  };
}

/**
 * Verifies the caller's Supabase access token (Bearer) and reads their module
 * access from their profile row — always current, no stale token claims.
 */
export async function requireOwner(request: Request): Promise<OwnerActor> {
  if (!isServerConfigured()) {
    throw new OwnerAuthError(
      "This isn’t set up on the server yet.",
      503,
    );
  }

  const { bearerToken, getServiceClient, verifyAccessToken } = await import(
    "@/lib/supabase/server"
  );
  const token = bearerToken(request);
  if (!token) {
    throw new OwnerAuthError("Missing Authorization bearer token.");
  }

  let user;
  try {
    user = await verifyAccessToken(token);
  } catch (err) {
    console.warn("[owner auth]", err instanceof Error ? err.message : err);
    throw new OwnerAuthError("Your session has ended. Please sign in again.");
  }

  const db = getServiceClient();

  if ((user.app_metadata as Record<string, unknown> | undefined)?.staff === true) {
    const { data, error } = await db
      .from("staff")
      .select("owner_id, restaurant_id, role, name, active")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data || data.active !== true || !isStaffRole(data.role)) {
      throw new OwnerAuthError("This staff login has been removed.", 403);
    }
    const account = await loadAccount(String(data.owner_id));
    if (account.suspended) throw new OwnerAuthError("This account is suspended.", 403);
    return {
      uid: user.id,
      email: "",
      modules: staffModules(data.role, account.modules),
      preset: "custom",
      approved: account.approved,
      accountUid: String(data.owner_id ?? ""),
      staff: {
        restaurantId: String(data.restaurant_id ?? ""),
        role: data.role,
        name: String(data.name ?? ""),
      },
    };
  }

  const { suspended, approved, modules } = await loadAccount(user.id);
  if (suspended) throw new OwnerAuthError("This account is suspended.", 403);

  return {
    uid: user.id,
    email: user.email?.trim().toLowerCase() ?? "",
    modules,
    preset: detectPreset(modules),
    approved,
    accountUid: user.id,
  };
}

/** Owner-only actions (plan, staff management): staff logins are refused. */
export async function requireAccountOwner(request: Request): Promise<OwnerActor> {
  const actor = await requireOwner(request);
  if (actor.staff) {
    throw new OwnerAuthError("Only the restaurant owner can do this.", 403);
  }
  return actor;
}

export async function requireOwnerModule(
  request: Request,
  key: ModuleKey,
): Promise<OwnerActor> {
  const actor = await requireOwner(request);
  if (actor.modules[key] !== true) {
    throw new OwnerAuthError(
      `The ${key} module is not enabled for your account.`,
      403,
    );
  }
  return actor;
}

export function ownerErrorResponse(err: unknown) {
  if (err instanceof OwnerAuthError) {
    return NextResponse.json(
      { code: "OWNER_AUTH", message: err.message },
      { status: err.status },
    );
  }
  if (
    err &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name?: string }).name === "ZodError"
  ) {
    const issue = (err as { issues?: Array<{ message?: string }> }).issues?.[0];
    return NextResponse.json(
      { code: "VALIDATION", message: issue?.message ?? "Invalid request." },
      { status: 400 },
    );
  }
  console.error("[owner api]", err);
  return NextResponse.json(
    {
      code: "OWNER_ERROR",
      message: "Something went wrong. Please try again.",
    },
    { status: 500 },
  );
}
