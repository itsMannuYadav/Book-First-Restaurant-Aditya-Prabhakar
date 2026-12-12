import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";
import { detectPreset, normalizeModules } from "@/constants/modules";
import type { ModuleKey, ModulePreset, OwnerModules } from "@/types";

export type OwnerActor = {
  uid: string;
  email: string;
  modules: OwnerModules;
  preset: ModulePreset;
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

  const { data, error } = await getServiceClient()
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
  };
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
