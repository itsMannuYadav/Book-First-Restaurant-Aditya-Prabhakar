import { NextResponse } from "next/server";
import { z } from "zod";
import { adminErrorResponse, requireAdmin } from "@/lib/admin/auth";
import { CATALOG_DISHES } from "@/data/dish-catalog";

export const runtime = "nodejs";

const MAX_BYTES = 2 * 1024 * 1024;
const dishId = z
  .string()
  .refine((id) => CATALOG_DISHES.some((dish) => dish.id === id), "Unknown dish.");

/** What the file really is, whatever it is called. */
function imageType(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Add or replace a library photo. */
export async function POST(request: Request) {
  try {
    const actor = await requireAdmin(request);
    const body = z
      .object({ dishId, data: z.string().min(100).max(Math.ceil((MAX_BYTES * 4) / 3) + 8, "Image must be 2 MB or smaller.") })
      .parse(await request.json());
    const bytes = Buffer.from(body.data, "base64");
    const type = imageType(bytes);
    if (!type) {
      return NextResponse.json({ code: "VALIDATION", message: "Use a JPG, PNG or WebP image." }, { status: 400 });
    }
    const { adminPlatform, adminSetLibraryPhoto } = await import("@/lib/admin/platform-server");
    await adminSetLibraryPhoto(body.dishId, { bytes, type });
    const { writeAdminAuditLog } = await import("@/lib/admin/audit");
    await writeAdminAuditLog({
      actor,
      action: "platform.photos",
      targetType: "platform",
      targetId: body.dishId,
      meta: { uploaded: body.dishId },
    });
    return NextResponse.json(await adminPlatform());
  } catch (err) {
    return adminErrorResponse(err);
  }
}

/** Drop the uploaded photo and go back to the built-in one, if there is one. */
export async function DELETE(request: Request) {
  try {
    const actor = await requireAdmin(request);
    const id = dishId.parse(new URL(request.url).searchParams.get("dishId"));
    const { adminPlatform, adminSetLibraryPhoto } = await import("@/lib/admin/platform-server");
    await adminSetLibraryPhoto(id, null);
    const { writeAdminAuditLog } = await import("@/lib/admin/audit");
    await writeAdminAuditLog({
      actor,
      action: "platform.photos",
      targetType: "platform",
      targetId: id,
      meta: { removedUpload: id },
    });
    return NextResponse.json(await adminPlatform());
  } catch (err) {
    return adminErrorResponse(err);
  }
}
