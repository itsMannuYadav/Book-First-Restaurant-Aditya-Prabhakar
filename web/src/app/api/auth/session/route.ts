import { NextResponse } from "next/server";
import { z } from "zod";
import { isServerConfigured } from "@/lib/supabase/env";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/constants/auth";
import { normalizeModules } from "@/constants/modules";
import { effectiveModules, parseAddOns } from "@/constants/plan";
import type { OwnerModules } from "@/types";
import { isAdminEmail } from "@/lib/admin/emails";

export const runtime = "nodejs";

const bodySchema = z.object({ accessToken: z.string().min(20) });

function cookieOptions(maxAge: number) {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

function base64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Stores a small hint cookie (role + modules) for `proxy.ts` to make
 * optimistic redirects. It is NOT a credential: every API route verifies the
 * Supabase access token, and the database enforces row level security.
 */
export async function POST(request: Request) {
  if (!isServerConfigured()) {
    // Without server access `proxy.ts` simply has nothing to read; that's fine.
    return NextResponse.json({ ok: false, reason: "server-not-configured" });
  }

  try {
    const { accessToken } = bodySchema.parse(await request.json());
    const { getServiceClient, verifyAccessToken } = await import(
      "@/lib/supabase/server"
    );
    const user = await verifyAccessToken(accessToken);

    if ((user.app_metadata as Record<string, unknown> | undefined)?.staff === true) {
      const { data: staff } = await getServiceClient()
        .from("staff")
        .select("modules, active")
        .eq("id", user.id)
        .maybeSingle();
      const claims = {
        sub: user.id,
        role: "staff",
        staff: true,
        admin: false,
        modules: staff?.active ? staff.modules : {},
      };
      const value = `${base64Url('{"alg":"none"}')}.${base64Url(JSON.stringify(claims))}.`;
      const res = NextResponse.json({ ok: true });
      res.cookies.set({ ...cookieOptions(SESSION_MAX_AGE_SECONDS), value });
      return res;
    }

    const { data } = await getServiceClient()
      .from("users")
      .select("role, modules, module_preset, add_ons")
      .eq("uid", user.id)
      .maybeSingle();

    const isAdmin = isAdminEmail(user.email) || data?.role === "admin";
    const claims: Record<string, unknown> = {
      sub: user.id,
      role: isAdmin ? "admin" : "owner",
      admin: isAdmin,
    };
    if (data?.modules) {
      claims.modules = effectiveModules(
        normalizeModules(data.modules as Partial<OwnerModules>),
        parseAddOns(data.add_ons),
      );
    }
    if (data?.module_preset) claims.preset = data.module_preset;

    const value = `${base64Url('{"alg":"none"}')}.${base64Url(JSON.stringify(claims))}.`;
    const res = NextResponse.json({ ok: true });
    res.cookies.set({ ...cookieOptions(SESSION_MAX_AGE_SECONDS), value });
    return res;
  } catch {
    const message = "Could not create a session.";
    const res = NextResponse.json({ ok: false, message }, { status: 400 });
    res.cookies.set({ ...cookieOptions(0), value: "" });
    return res;
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({ ...cookieOptions(0), value: "" });
  return res;
}
