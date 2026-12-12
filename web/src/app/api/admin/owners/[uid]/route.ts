import { NextResponse } from "next/server";
import { z } from "zod";
import { adminErrorResponse, requireAdmin } from "@/lib/admin/auth";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ uid: string }> },
) {
  try {
    await requireAdmin(request);
    const { uid } = await context.params;
    const { adminGetOwnerDetail } = await import("@/lib/admin/server");
    const detail = await adminGetOwnerDetail(uid);
    if (!detail) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Owner not found." },
        { status: 404 },
      );
    }
    return NextResponse.json(detail);
  } catch (err) {
    return adminErrorResponse(err);
  }
}

const patchSchema = z
  .object({
    accountStatus: z.enum(["pending", "active", "suspended"]).optional(),
    suspendReason: z.string().optional(),
    preset: z
      .enum(["core", "menu_only", "billing_only", "full", "custom"])
      .optional(),
    modules: z
      .object({
        menu: z.boolean(),
        orders: z.boolean(),
        billing: z.boolean(),
        staff: z.boolean(),
      })
      .partial()
      .optional(),
    /** Record a payment for one add-on. */
    markPaid: z
      .object({
        addOn: z.enum(["orders", "billing", "staff"]),
        months: z.number().int().min(1).max(24),
      })
      .optional(),
  })
  .refine(
    (v) =>
      v.markPaid !== undefined ||
      v.accountStatus !== undefined ||
      v.preset !== undefined ||
      v.modules !== undefined,
    { message: "Nothing to update." },
  );

export async function PATCH(
  request: Request,
  context: { params: Promise<{ uid: string }> },
) {
  try {
    const actor = await requireAdmin(request);
    const { uid } = await context.params;
    const body = patchSchema.parse(await request.json());
    const { adminPatchOwner } = await import("@/lib/admin/server");
    const { writeAdminAuditLog } = await import("@/lib/admin/audit");
    if (body.markPaid) {
      const { markAddOnPaid } = await import("@/lib/owner/entitlements-server");
      const state = await markAddOnPaid(uid, body.markPaid.addOn, body.markPaid.months);
      await writeAdminAuditLog({
        actor,
        action: "owner.addon_paid",
        targetType: "user",
        targetId: uid,
        meta: { ...body.markPaid, paidUntil: state.addOns[body.markPaid.addOn]?.paidUntil },
      });
      return NextResponse.json({ state });
    }
    const owner = await adminPatchOwner(uid, {
      accountStatus: body.accountStatus,
      suspendReason: body.suspendReason,
      preset: body.preset,
      modules: body.modules,
      actorEmail: actor.email,
    });
    await writeAdminAuditLog({
      actor,
      action: body.accountStatus
        ? `owner.${body.accountStatus}`
        : "owner.modules",
      targetType: "user",
      targetId: uid,
      meta: {
        suspendReason: body.suspendReason,
        preset: body.preset,
        modules: body.modules,
        resultingModules: owner.modules,
      },
    });
    return NextResponse.json({ owner });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
