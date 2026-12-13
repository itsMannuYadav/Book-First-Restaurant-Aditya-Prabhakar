import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";
import { detectPreset, normalizeModules } from "@/constants/modules";
import type { ModuleKey, ModulePreset, OwnerModules } from "@/types";
import { isStaffRole, type StaffRole } from "@/constants/staff";

export type OwnerActor = {
  uid: string;
  email: string;
  modules: OwnerModules;
  preset: ModulePreset;
  /** The restaurant owner this caller acts for (their own uid for owners). */
  accountUid: string;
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
 * Verifies the caller's Supabase access token (Bearer) and reads their module
 * access from their profile row — always current, no stale token claims.
 */
export async function requireOwner(request: Request): Promise<OwnerActor> {
  if (!isServerConfigured()) {
    throw new OwnerAuthError(
      "Supabase server access is not configured (SUPABASE_SERVICE_ROLE_KEY).",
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
    const detail = err instanceof Error ? err.message : "token error";
    throw new OwnerAuthError(`Invalid or expired auth token. (${detail})`);
  }

  const db = getServiceClient();

  if ((user.app_metadata as Record<string, unknown> | undefined)?.staff === true) {
    const { data, error } = await db
      .from("staff")
      .select("owner_id, restaurant_id, role, name, active, modules")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data || data.active !== true || !isStaffRole(data.role)) {
      throw new OwnerAuthError("This staff login has been removed.", 403);
    }
    return {
      uid: user.id,
      email: "",
      modules: { ...normalizeModules(data.modules as Partial<OwnerModules> | null), staff: false },
      preset: "custom",
      accountUid: String(data.owner_id ?? ""),
      staff: {
        restaurantId: String(data.restaurant_id ?? ""),
        role: data.role,
        name: String(data.name ?? ""),
      },
    };
  }

  const { data, error } = await db
    .from("users")
    .select("modules, account_status")
    .eq("uid", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.account_status === "suspended") {
    throw new OwnerAuthError("This account is suspended.", 403);
  }
  const modules = normalizeModules(
    (data?.modules as Partial<OwnerModules> | null | undefined) ?? undefined,
  );

  return {
    uid: user.id,
    email: user.email?.trim().toLowerCase() ?? "",
    modules,
    preset: detectPreset(modules),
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
      message: err instanceof Error ? err.message : "Unexpected error.",
    },
    { status: 500 },
  );
}
