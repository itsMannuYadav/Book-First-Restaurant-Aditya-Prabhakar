import { NextResponse } from "next/server";
import { z } from "zod";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const bodySchema = z.object({
  restaurantName: z.string().trim().min(1).max(120).optional(),
});

/**
 * Creates the signed-in user's profile (and, for owners, their restaurant
 * with a starter menu). Runs on the server so new owners always start
 * "pending" and admins are recognised from ADMIN_EMAILS.
 */
export async function POST(request: Request) {
  if (!isServerConfigured()) {
    return NextResponse.json(
      {
        code: "NOT_CONFIGURED",
        message:
          "Sign-up isn’t available right now. Please try again later.",
      },
      { status: 503 },
    );
  }

  try {
    const { bearerToken, verifyAccessToken } = await import("@/lib/supabase/server");
    const token = bearerToken(request);
    if (!token) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", message: "Missing Authorization bearer token." },
        { status: 401 },
      );
    }

    let user;
    try {
      user = await verifyAccessToken(token);
    } catch {
      return NextResponse.json(
        {
          code: "UNAUTHORIZED",
          message: "Your session has ended. Please sign in again.",
        },
        { status: 401 },
      );
    }

    // Staff PIN logins act for their owner and never get a workspace.
    if ((user.app_metadata as Record<string, unknown> | undefined)?.staff === true) {
      return NextResponse.json(
        { code: "STAFF", message: "Staff logins don’t have their own workspace." },
        { status: 403 },
      );
    }

    const text = await request.text();
    const body = bodySchema.parse(text ? JSON.parse(text) : {});

    const { ensureWorkspaceForUser } = await import("@/lib/supabase/workspace-server");
    const profile = await ensureWorkspaceForUser(user, body.restaurantName);
    return NextResponse.json({ profile });
  } catch (err) {
    console.error("[POST /api/auth/bootstrap]", err);
    return NextResponse.json(
      {
        code: "BOOTSTRAP_FAILED",
        message: "Could not set up your workspace. Please try again.",
      },
      { status: 500 },
    );
  }
}
