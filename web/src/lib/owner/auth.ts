import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin-env";
import { normalizeModules, resolveModules } from "@/constants/modules";
import type { ModuleKey, ModulePreset, OwnerModules } from "@/types";
import { isStaffRole, type StaffRole } from "@/constants/staff";
import { COLLECTIONS } from "@/lib/firebase/collections";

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
 * Verifies the caller's Firebase ID token (Bearer) and resolves their module
 * access from custom claims, falling back to the Firestore user doc when the
 * token predates an entitlement change.
 */
export async function requireOwner(request: Request): Promise<OwnerActor> {
  if (!isAdminConfigured()) {
    throw new OwnerAuthError(
      "Firebase Admin is not configured on the server.",
      503,
    );
  }

  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match?.[1]) {
    throw new OwnerAuthError("Missing Authorization bearer token.");
  }

  const { getAdminAuth, getAdminDb } = await import("@/lib/firebase/admin");

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(match[1]);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "token error";
    throw new OwnerAuthError(`Invalid or expired auth token. (${detail})`);
  }

  if (decoded.staff === true) {
    const snap = await getAdminDb()
      .collection(COLLECTIONS.staff)
      .doc(decoded.uid)
      .get();
    const data = snap.data();
    if (!snap.exists || !data || data.active !== true || !isStaffRole(data.role)) {
      throw new OwnerAuthError("This staff login has been removed.", 403);
    }
    return {
      uid: decoded.uid,
      email: "",
      modules: normalizeModules(data.modules as Partial<OwnerModules>),
      preset: "custom",
      accountUid: String(data.ownerId ?? ""),
      staff: {
        restaurantId: String(data.restaurantId ?? ""),
        role: data.role,
        name: String(data.name ?? ""),
      },
    };
  }

  const claimModules = decoded.modules as Partial<OwnerModules> | undefined;
  const claimPreset = decoded.preset as ModulePreset | undefined;

  let modules: OwnerModules;
  if (claimModules || claimPreset) {
    modules = resolveModules({ preset: claimPreset, modules: claimModules });
  } else {
    const snap = await getAdminDb().collection("users").doc(decoded.uid).get();
    modules = normalizeModules(
      snap.data()?.modules as Partial<OwnerModules> | undefined,
    );
  }

  return {
    uid: decoded.uid,
    email: decoded.email?.trim().toLowerCase() ?? "",
    modules,
    preset: (claimPreset as ModulePreset) ?? "custom",
    accountUid: decoded.uid,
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
