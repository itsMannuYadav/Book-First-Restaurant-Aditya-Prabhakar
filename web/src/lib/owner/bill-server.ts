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
import { assertDiscount, logMoney } from "@/lib/pos/money-log-server";
import { paidWith, paymentsTotal } from "@/features/billing/lib/payments";
import type { Bill, BillPayment, PaymentMode } from "@/types";

/** A payment sent again because its first answer got lost. */
const REPLAY_MS = 2 * 60 * 1000;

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
  discountReason?: string,
): Promise<Bill> {
  await assertStaffRestaurant(billId, actor);
  if (actor.staff) {
    const draft = await getServiceClient().from("bills").select("discount, subtotal").eq("id", billId).maybeSingle();
    throwIfError(draft.error);
    const discount = draft.data?.discount as { type?: string; value?: number } | null | undefined;
    if (discount?.value) {
      await assertDiscount(actor, actor.staff.restaurantId, [
        { discount: { type: discount.type === "percent" ? "percent" : "amount", value: Number(discount.value) }, subtotal: Number(draft.data?.subtotal ?? 0) },
      ]);
    }
  }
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
  if (finalized.discount.amount > 0) {
    await logMoney(actor, finalized.restaurantId, [
      { kind: "discount", refId: finalized.id, label: finalized.billLabel, amount: finalized.discount.amount, reason: discountReason },
    ]);
  }
  await writeBillAuditLog({
    actor,
    action: "bill.finalize",
    billId,
    meta: { billNumber: finalized.billNumber, billLabel: finalized.billLabel },
  });
  return finalized;
}

export async function setBillStatus(
  givenId: string,
  actor: OwnerActor,
  target: "paid" | "void",
  payment: {
    mode?: PaymentMode;
    /** Paid in several parts. */
    payments?: BillPayment[];
    /** When the money was taken, for a payment saved without internet. */
    takenAt?: string;
  } = {},
  /** Why it is voided. */
  reason?: string,
): Promise<Bill> {
  const db = getServiceClient();
  const { payments, takenAt } = payment;
  const paymentMode = payments ? paidWith(payments).paymentMode : payment.mode;
  const found = await db.from("bills").select("*").eq("id", givenId).maybeSingle();
  throwIfError(found.error);
  // A device pays by its own key when the bill's answer never reached it.
  const data =
    found.data ??
    (await db.from("bills").select("*").eq("client_key", givenId).eq("owner_id", actor.accountUid).maybeSingle()).data;
  const billId = String(data?.id ?? givenId);
  await assertStaffRestaurant(billId, actor);
  if (!data) throw new OwnerAuthError("Bill not found.", 404);

  const bill = mapBillRow(data);
  if (bill.ownerId !== actor.accountUid) {
    throw new OwnerAuthError("This bill belongs to another account.", 403);
  }

  // The money is in the till, so an offline payment is never refused: if the
  // bill moved on meanwhile, the owner is told to look.
  if (takenAt && bill.status !== "finalized") {
    const replay =
      bill.status === "paid" &&
      bill.paymentMode === (paymentMode ?? "cash") &&
      Math.abs(Date.parse(bill.paidAt ?? "") - Date.parse(takenAt)) < REPLAY_MS;
    if (replay || bill.checks?.includes("paid_twice")) return bill;
    const flagged = await db
      .from("bills")
      .update({ checks: [...(bill.checks ?? []), "paid_twice"] })
      .eq("id", billId)
      .select("*")
      .single();
    throwIfError(flagged.error);
    return mapBillRow(flagged.data);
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
    patch.paid_at = takenAt ? new Date(Math.min(Date.parse(takenAt), Date.now())).toISOString() : timestamp;
    patch.payment_mode = paymentMode ?? "cash";
    if (payments) {
      patch.payments = payments;
      if (paymentsTotal(payments) !== bill.total) {
        // Taken offline, the money is already in the till: keep it, and say so.
        if (!takenAt) throw new OwnerAuthError("The payments don’t add up to the bill. Check the amounts.", 422);
        patch.checks = [...new Set([...(bill.checks ?? []), "total_differs"])];
      }
    }
  }
  if (target === "void") patch.voided_at = timestamp;

  // Only apply if the status hasn't changed since we read it.
  const updated = await db
    .from("bills")
    .update(patch)
    .eq("id", billId)
    .eq("status", bill.status)
    .select("*");
  if (updated.error?.code === "PGRST204") {
    throw new OwnerAuthError("Splitting isn’t ready yet: run the newest SQL file in Supabase first.", 503);
  }
  throwIfError(updated.error);
  const row = (updated.data ?? [])[0];
  if (!row) {
    throw new OwnerAuthError("This bill was just changed. Refresh and try again.", 409);
  }

  if (target === "void") {
    await logMoney(actor, bill.restaurantId, [{ kind: "void", refId: billId, label: bill.billLabel, amount: bill.total, reason }]);
  }
  await writeBillAuditLog({
    actor,
    action: `bill.${target}`,
    billId,
    ...(target === "paid" ? { meta: { paymentMode: patch.payment_mode, ...(payments ? { payments } : {}) } } : {}),
  });
  return mapBillRow(row);
}
