import { getServiceClient } from "@/lib/supabase/server";
import { throwIfError } from "@/lib/supabase/rows";
import { mapBillRow } from "@/lib/supabase/bills";
import { nowIso } from "@/lib/utils/string";
import {
  BILL_STATUS_TRANSITIONS,
  financialYearKey,
  istNow,
} from "@/constants/billing";
import { OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import type { Bill, PaymentMode } from "@/types";

async function writeBillAuditLog(input: {
  actor: OwnerActor;
  action: string;
  billId: string;
  meta?: Record<string, unknown>;
}) {
  const { error } = await getServiceClient().from("bill_audit_logs").insert({
    actor_uid: input.actor.uid,
    actor_email: input.actor.email,
    action: input.action,
    bill_id: input.billId,
    meta: input.meta ?? {},
    created_at: nowIso(),
  });
  if (error) console.error("[bill audit] write failed", error);
}

/** Postgres error codes raised by public.finalize_bill → HTTP status. */
const FINALIZE_STATUS: Record<string, number> = {
  P0002: 404,
  "42501": 403,
  P0001: 409,
  "22023": 422,
};

/** Staff only touch bills of the restaurant they work at. */
async function assertStaffRestaurant(billId: string, actor: OwnerActor) {
  if (!actor.staff) return;
  const { data, error } = await getServiceClient()
    .from("bills")
    .select("restaurant_id")
    .eq("id", billId)
    .maybeSingle();
  throwIfError(error);
  if (data?.restaurant_id !== actor.staff.restaurantId) {
    throw new OwnerAuthError("Bill not found.", 404);
  }
}

/** Assigns the gapless per-restaurant, per-financial-year number and freezes identity. */
export async function finalizeBill(
  billId: string,
  actor: OwnerActor,
): Promise<Bill> {
  await assertStaffRestaurant(billId, actor);
  const fyKey = financialYearKey(istNow()); // FY in IST, matching the invoice
  const { data, error } = await getServiceClient().rpc("finalize_bill", {
    p_bill_id: billId,
    // Staff bill for their owner: ownership is checked against the account.
    p_actor: actor.accountUid,
    p_fy_key: fyKey,
  });
  if (error) {
    const status = error.code ? FINALIZE_STATUS[error.code] : undefined;
    if (status) throw new OwnerAuthError(error.message, status);
    throwIfError(error);
  }

  const finalized = mapBillRow(data);
  await writeBillAuditLog({
    actor,
    action: "bill.finalize",
    billId,
    meta: { billNumber: finalized.billNumber, billLabel: finalized.billLabel },
  });
  return finalized;
}

export async function setBillStatus(
  billId: string,
  actor: OwnerActor,
  target: "paid" | "void",
  paymentMode?: PaymentMode,
): Promise<Bill> {
  await assertStaffRestaurant(billId, actor);
  const db = getServiceClient();
  const { data, error } = await db
    .from("bills")
    .select("*")
    .eq("id", billId)
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new OwnerAuthError("Bill not found.", 404);

  const bill = mapBillRow(data);
  if (bill.ownerId !== actor.accountUid) {
    throw new OwnerAuthError("This bill belongs to another account.", 403);
  }

  const allowed = BILL_STATUS_TRANSITIONS[bill.status] ?? [];
  if (!allowed.includes(target)) {
    throw new OwnerAuthError(
      `A ${bill.status} bill can’t be marked ${target}.`,
      409,
    );
  }

  const timestamp = nowIso();
  const patch: Record<string, unknown> = { status: target, updated_at: timestamp };
  if (target === "paid") {
    patch.paid_at = timestamp;
    patch.payment_mode = paymentMode ?? "cash";
  }
  if (target === "void") patch.voided_at = timestamp;

  // Only apply if the status hasn't changed since we read it.
  const updated = await db
    .from("bills")
    .update(patch)
    .eq("id", billId)
    .eq("status", bill.status)
    .select("*");
  throwIfError(updated.error);
  const row = (updated.data ?? [])[0];
  if (!row) {
    throw new OwnerAuthError("This bill was just changed. Refresh and try again.", 409);
  }

  await writeBillAuditLog({
    actor,
    action: `bill.${target}`,
    billId,
    ...(target === "paid" ? { meta: { paymentMode: patch.payment_mode } } : {}),
  });
  return mapBillRow(row);
}
