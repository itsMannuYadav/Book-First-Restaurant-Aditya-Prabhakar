import { randomBytes } from "node:crypto";
import { OwnerAuthError } from "@/lib/owner/auth";
import { COLLECT, KEY_ID, razorpay, RazorpayError, seal, toPaise, unseal, validPayment, validWebhook, type RazorpayPayment } from "@/lib/payments/razorpay";
import { readServiceRoleKey } from "@/lib/supabase/env";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { nowIso } from "@/lib/utils/string";

const NOT_RUN = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);
type Keys = { keyId: string; keySecret: string; webhookSecret: string };
export type PayState = "paid" | "waiting" | "failed";

/** null: this restaurant doesn't take payments online. */
export async function paymentKeys(restaurantId: string): Promise<Keys | null> {
  const { data, error } = await getServiceClient().from("payment_keys").select("key_id, key_secret, webhook_secret").eq("restaurant_id", restaurantId).maybeSingle();
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  const master = readServiceRoleKey();
  if (!data || !master) return null;
  const keySecret = unseal(String(data.key_secret), master);
  const webhookSecret = unseal(String(data.webhook_secret), master);
  return keySecret && webhookSecret ? { keyId: String(data.key_id), keySecret, webhookSecret } : null;
}

/** Can a guest pay here now? The keys are set, and it is in the restaurant's plan. */
export async function takesOnline(restaurantId: string): Promise<boolean> {
  if (!(await paymentKeys(restaurantId))) return false;
  const { data, error } = await getServiceClient().rpc("place_has", { rid: restaurantId, mod: "online" });
  if (error?.code && NOT_RUN.has(error.code)) return true;
  throwIfError(error);
  return data === true;
}

// --- The owner's setting ----------------------------------------------------

async function ownPlace(ownerId: string, restaurantId: string) {
  const { data, error } = await getServiceClient().from("restaurants").select("id").eq("id", restaurantId).eq("owner_id", ownerId).maybeSingle();
  throwIfError(error);
  if (!data) throw new OwnerAuthError("Restaurant not found.", 404);
}

/** null until 20270107000000_online_payments.sql has run. */
export async function paymentSetting(ownerId: string, restaurantId: string): Promise<{ keyId: string; webhookSecret: string } | null> {
  await ownPlace(ownerId, restaurantId);
  const { error } = await getServiceClient().from("payment_keys").select("restaurant_id").limit(1);
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  const keys = await paymentKeys(restaurantId);
  return { keyId: keys?.keyId ?? "", webhookSecret: keys?.webhookSecret ?? "" };
}

/** Kept only after Razorpay accepted them. */
export async function savePaymentKeys(ownerId: string, restaurantId: string, keyId: string, keySecret: string): Promise<{ keyId: string; webhookSecret: string }> {
  await ownPlace(ownerId, restaurantId);
  if (!KEY_ID.test(keyId)) throw new OwnerAuthError("The key ID starts with rzp_live_ or rzp_test_. Copy it from Razorpay.", 400);
  try {
    await razorpay({ keyId, keySecret }, "payments?count=1");
  } catch (err) {
    if (err instanceof RazorpayError && err.status === 401) throw new OwnerAuthError("Razorpay didn’t accept these keys. Copy both again.", 400);
    console.error("[razorpay keys]", err);
    throw new OwnerAuthError("Couldn’t reach Razorpay. Try again in a minute.", 502);
  }
  const master = readServiceRoleKey()!;
  // The same one again, so what is already pasted into Razorpay keeps working.
  const webhookSecret = (await paymentKeys(restaurantId))?.webhookSecret ?? randomBytes(24).toString("hex");
  const { error } = await getServiceClient()
    .from("payment_keys")
    .upsert({ restaurant_id: restaurantId, key_id: keyId, key_secret: seal(keySecret, master), webhook_secret: seal(webhookSecret, master), updated_at: nowIso() }, { onConflict: "restaurant_id" });
  throwIfError(error);
  return { keyId, webhookSecret };
}

export async function removePaymentKeys(ownerId: string, restaurantId: string): Promise<void> {
  await ownPlace(ownerId, restaurantId);
  const { error } = await getServiceClient().from("payment_keys").delete().eq("restaurant_id", restaurantId);
  throwIfError(error);
}

// --- Paying -----------------------------------------------------------------

type Open = { id: string; amount: number };

async function settle(payment: RazorpayPayment): Promise<PayState> {
  if (payment.status === "failed") return "failed";
  // "authorized": the bank said yes; Razorpay collects it in a moment and tells us.
  if (payment.status !== "captured" || !payment.order_id) return "waiting";
  const { data, error } = await getServiceClient().rpc("online_paid", {
    p_order: payment.order_id,
    p_payment: payment.id,
    p_method: payment.method,
    p_amount: payment.currency === "INR" ? payment.amount / 100 : 0,
  });
  throwIfError(error);
  return data === "unknown" ? "waiting" : "paid";
}

async function openOrder(billId: string, keyId: string): Promise<Open | null> {
  const { data, error } = await getServiceClient().from("online_payments").select("id, amount").eq("bill_id", billId).eq("key_id", keyId).eq("status", "open").maybeSingle();
  throwIfError(error);
  return data ? { id: String(data.id), amount: Number(data.amount) } : null;
}

/** Money that arrived while the guest's phone was closed. */
async function lookAgain(keys: Keys, open: Open): Promise<PayState | null> {
  const { items } = await razorpay<{ items: RazorpayPayment[] }>(keys, `orders/${encodeURIComponent(open.id)}/payments`);
  const good = items.find((p) => p.status === "captured") ?? items.find((p) => p.status === "authorized");
  return good ? settle(good) : null;
}

export type Checkout = { keyId: string; orderId: string; amount: number };

/** One Razorpay order per bill, so two phones can't both pay it. */
export async function startPayment(bill: { id: string; label: string; restaurantId: string; total: number }): Promise<Checkout | { state: PayState }> {
  const keys = await paymentKeys(bill.restaurantId);
  if (!keys) throw new OwnerAuthError("This restaurant doesn’t take payments online.", 409);
  let open = await openOrder(bill.id, keys.keyId);
  if (open) {
    const state = await lookAgain(keys, open);
    if (state) return { state };
  } else {
    // A payment that was already started can always be finished.
    if (!(await takesOnline(bill.restaurantId))) throw new OwnerAuthError("This restaurant doesn’t take payments online.", 409);
    const order = await razorpay<{ id: string }>(keys, "orders", {
      amount: toPaise(bill.total),
      currency: "INR",
      receipt: bill.label.slice(0, 40),
      notes: { bill: bill.label },
      payment: COLLECT,
    });
    const { error } = await getServiceClient().from("online_payments").insert({
      id: order.id, restaurant_id: bill.restaurantId, bill_id: bill.id, bill_label: bill.label, key_id: keys.keyId, amount: bill.total,
    });
    // Someone else at the table was a moment faster: theirs is the one.
    if (error?.code === "23505") open = await openOrder(bill.id, keys.keyId);
    else throwIfError(error);
    open ??= { id: order.id, amount: bill.total };
  }
  return { keyId: keys.keyId, orderId: open.id, amount: toPaise(open.amount) };
}

/** The phone says it paid. Checked with Razorpay before anyone believes it. */
export async function finishPayment(bill: { id: string; restaurantId: string }, paymentId: string, signature: string): Promise<PayState> {
  const keys = await paymentKeys(bill.restaurantId);
  const open = keys && (await openOrder(bill.id, keys.keyId));
  // Razorpay's own message was faster, and the bill shows it.
  if (!keys || !open) return "waiting";
  // Forged, or signed with another of the account's secrets, which Razorpay
  // allows several of. Only its own answer about our order settles that.
  if (!validPayment(open.id, paymentId, signature, keys.keySecret)) return (await lookAgain(keys, open)) ?? "failed";
  const payment = await razorpay<RazorpayPayment>(keys, `payments/${encodeURIComponent(paymentId)}`);
  return payment.order_id === open.id ? settle(payment) : "failed";
}

/** Razorpay's message. false: not from them. */
export async function razorpayMessage(restaurantId: string, raw: string, signature: string): Promise<boolean> {
  const keys = await paymentKeys(restaurantId);
  if (!keys || !validWebhook(raw, signature, keys.webhookSecret)) return false;
  const event = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: RazorpayPayment } } };
  const payment = event.payload?.payment?.entity;
  if (!payment?.order_id || !["payment.captured", "order.paid"].includes(event.event ?? "")) return true;
  // The secret belongs to one restaurant: it can only settle its own bills.
  const { data, error } = await getServiceClient().from("online_payments").select("id").eq("id", payment.order_id).eq("restaurant_id", restaurantId).maybeSingle();
  throwIfError(error);
  if (data) await settle(payment);
  return true;
}
