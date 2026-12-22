import { NextResponse } from "next/server";
import { isAdminEmail } from "@/lib/admin/emails";
import { isServerConfigured } from "@/lib/supabase/env";

export type AdminActor = {
  uid: string;
  email: string;
};

export class AdminAuthError extends Error {
  status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = "AdminAuthError";
    this.status = status;
  }
}

/** Verifies the caller's Supabase access token and the admin email allowlist. */
export async function requireAdmin(request: Request): Promise<AdminActor> {
  if (!isServerConfigured()) {
    throw new AdminAuthError(
      "Supabase server access is not configured (SUPABASE_SERVICE_ROLE_KEY).",
      503,
    );
  }

  const { bearerToken, verifyAccessToken } = await import("@/lib/supabase/server");
  const token = bearerToken(request);
  if (!token) {
    throw new AdminAuthError("Missing Authorization bearer token.");
  }

  let user;
  try {
    user = await verifyAccessToken(token);
  } catch (err) {
    console.warn("[admin auth]", err instanceof Error ? err.message : err);
    throw new AdminAuthError("Your session has ended. Please sign in again.");
  }

  const email = user.email?.trim().toLowerCase() ?? "";
  if (!isAdminEmail(email)) {
    throw new AdminAuthError("Not authorized for the admin console.", 403);
  }

  return { uid: user.id, email };
}

export function adminErrorResponse(err: unknown) {
  if (err instanceof AdminAuthError) {
    return NextResponse.json(
      { code: "ADMIN_AUTH", message: err.message },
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
      {
        code: "VALIDATION",
        message: issue?.message ?? "Invalid request.",
      },
      { status: 400 },
    );
  }
  console.error("[admin api]", err);
  return NextResponse.json(
    {
      code: "ADMIN_ERROR",
      message: err instanceof Error ? err.message : "Unexpected admin error.",
    },
    { status: 500 },
  );
}
