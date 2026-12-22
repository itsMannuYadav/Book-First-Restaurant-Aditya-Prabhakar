import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";

export const runtime = "nodejs";

const bodySchema = z.object({
  from: z.string().min(1).max(128),
  name: z.string().trim().min(2, "Enter the branch’s name.").max(80),
  address: z.string().trim().max(300).default(""),
  menu: z.enum(["shared", "copy", "empty"]),
});

export async function POST(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const body = bodySchema.parse(await request.json());
    const { addBranch } = await import("@/lib/owner/branches-server");
    return NextResponse.json({ id: await addBranch(actor, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
