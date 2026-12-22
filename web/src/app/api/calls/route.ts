import { NextResponse } from "next/server";
import { z } from "zod";
import { CALL_LIMITS } from "@/constants/orders";
import { loadAccount } from "@/lib/owner/auth";
import { limitKey, takeLimits } from "@/lib/security/limits";
import { isServerConfigured } from "@/lib/supabase/env";
import { throwIfError } from "@/lib/supabase/rows";
import { clientIp } from "@/lib/utils/client-ip";
import type { RestaurantTable } from "@/types";

export const runtime = "nodejs";

const bodySchema = z.object({
  restaurantId: z.string().min(1).max(128),
  tableId: z.string().min(1).max(64),
  kind: z.enum(["waiter", "water", "bill"]),
});

const refuse = (status: number, message: string) => NextResponse.json({ message }, { status });

/** A guest asks for a waiter, water or the bill from their table. */
export async function POST(request: Request) {
  if (!isServerConfigured()) return refuse(503, "Not available right now.");
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, "Invalid request.");
  const { restaurantId, tableId, kind } = parsed.data;

  try {
    const { windowSeconds, perAddress, perTable } = CALL_LIMITS;
    const allowed = await takeLimits([
      [limitKey("call-ip", clientIp(request)), perAddress, windowSeconds],
      [limitKey("call-table", restaurantId, tableId), perTable, windowSeconds],
    ]);
    if (!allowed.ok) return refuse(429, "Too many calls. Please wait a few minutes.");

    const { getServiceClient } = await import("@/lib/supabase/server");
    const db = getServiceClient();
    const { data, error } = await db
      .from("restaurants")
      .select("owner_id, status, ordering_enabled, tables")
      .eq("id", restaurantId)
      .maybeSingle();
    throwIfError(error);
    const table = ((data?.tables as RestaurantTable[] | null) ?? []).find((t) => t.id === tableId && t.isActive);
    if (!data || !table || data.status !== "published" || !data.ordering_enabled) {
      return refuse(403, "Not available right now.");
    }
    const account = await loadAccount(String(data.owner_id));
    if (account.suspended || !account.modules.orders) return refuse(403, "Not available right now.");

    const insert = await db
      .from("service_calls")
      .insert({ restaurant_id: restaurantId, table_id: table.id, table_label: table.label, kind });
    // Already asked and nobody has come yet: the first call still stands.
    if (insert.error?.code !== "23505") throwIfError(insert.error);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[POST /api/calls]", err);
    return refuse(500, "Something went wrong. Please try again.");
  }
}
