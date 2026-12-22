import { NextResponse } from "next/server";
import { z } from "zod";
import { adminErrorResponse, requireAdmin } from "@/lib/admin/auth";
import { CATALOG_DISHES } from "@/data/dish-catalog";
import { isOccasionId } from "@/lib/menu/occasions";
import { isOccasionDay } from "@/lib/platform/settings";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const { adminPlatform } = await import("@/lib/admin/platform-server");
    return NextResponse.json(await adminPlatform());
  } catch (err) {
    return adminErrorResponse(err);
  }
}

const KNOWN_DISHES = new Set(CATALOG_DISHES.map((dish) => dish.id));

/** One change at a time, so each lands in the log as what it was. */
const patchSchema = z.union([
  z.strictObject({ hidePhoto: z.string().refine((id) => KNOWN_DISHES.has(id), "Unknown dish."), hidden: z.boolean() }),
  z.strictObject({ looksOn: z.boolean() }),
  z.strictObject({ muteOccasion: z.string().refine(isOccasionId, "Unknown festival."), muted: z.boolean() }),
  z
    .strictObject({ occasionKey: z.string().max(40), day: z.string().max(10).nullable() })
    .refine((v) => v.day === null || isOccasionDay(v.occasionKey, v.day), "Choose a date in the same year."),
  z.strictObject({ scanOn: z.boolean() }),
  z.strictObject({ autoApprove: z.boolean() }),
  z.strictObject({ aiDailyLimit: z.number().int().min(1).max(100_000).nullable() }),
]);
export type PlatformPatch = z.infer<typeof patchSchema>;

export async function PATCH(request: Request) {
  try {
    const actor = await requireAdmin(request);
    const body = patchSchema.parse(await request.json());
    const { adminPatchPlatform, adminPlatform } = await import("@/lib/admin/platform-server");
    const action = await adminPatchPlatform(body);
    const { writeAdminAuditLog } = await import("@/lib/admin/audit");
    await writeAdminAuditLog({ actor, action, targetType: "platform", targetId: "settings", meta: body });
    return NextResponse.json(await adminPlatform());
  } catch (err) {
    return adminErrorResponse(err);
  }
}
