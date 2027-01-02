import { MESSAGE_PACKS, messagesIncluded, type PackSize } from "@/constants/guest-messages";
import { ADD_ONS, MAX_PLACES, addOnPhase, basketTime, effectiveModules, needsOf, parseAddOns, quoteBasket, type BillingCycle } from "@/constants/plan";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { OwnerAuthError } from "@/lib/owner/auth";
import { currentOffer } from "@/lib/owner/offers-server";
import { reconcilePlan, startTrials } from "@/lib/owner/entitlements-server";
import { COLLECT, KEY_ID, razorpay, toPaise, validPayment, validWebhook, type RazorpayPayment } from "@/lib/payments/razorpay";
import { tellPackPaid, tellPaid } from "@/lib/reminders/whatsapp-server";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { normalizeModules } from "@/constants/modules";
import type { AddOnKey, OwnerModules } from "@/types";

/** What owners pay us, into the platform's own Razorpay account. */

/** 42703: a column of 20270114000000_pick_features.sql is missing. */
const NOT_RUN = new Set(["42P01", "42703", "42883", "PGRST202", "PGRST205"]);

export type PlatformKeys = { keyId: string; keySecret: string; webhookSecret: string };

/**
 * The keys to use for this owner, or null when they can't pay online. Test
 * keys take pretend money, so only the one account under test may use them.
 */
export function platformKeys(email: string, env: Record<string, string | undefined> = process.env): PlatformKeys | null {
  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";
  // Without the webhook a closed browser could lose a payment.
  if (!KEY_ID.test(keyId) || !keySecret || !webhookSecret) return null;
  if (keyId.startsWith("rzp_test_")) {
    const tester = env.RAZORPAY_TEST_EMAIL?.trim().toLowerCase();
    if (!tester || tester !== email.trim().toLowerCase()) return null;
  }
  return { keyId, keySecret, webhookSecret };
}

/** False until keys are set and 20270114000000_pick_features.sql has run. */
export async function canPayOnline(email: string): Promise<boolean> {
  if (!platformKeys(email)) return false;
  const { error } = await getServiceClient().from("platform_payments").select("id, until").limit(1);
  if (error?.code && NOT_RUN.has(error.code)) return false;
  throwIfError(error);
  return true;
}

export type PlanCheckout = { keyId: string; orderId: string; amount: number };

/**
 * The price is worked out here, never taken from the browser. `seen` is the
 * total the owner was looking at: if an offer ran out meanwhile, they are told
 * before the payment window shows another amount.
 */
export async function startPlanPayment(owner: { uid: string; email: string }, addOns: AddOnKey[], cycle: BillingCycle, seen?: number, places?: number): Promise<PlanCheckout> {
  const keys = platformKeys(owner.email);
  if (!keys || !(await canPayOnline(owner.email))) throw new OwnerAuthError("Online payment isn’t available yet.", 409);
  if (await findMissedPayments(owner)) throw new OwnerAuthError("Your earlier payment has just arrived. Refresh the page.", 409);
  const wanted = Array.from(new Set(addOns));
  const { data, error } = await getServiceClient().from("users").select("add_ons, modules").eq("uid", owner.uid).maybeSingle();
  throwIfError(error);
  const current = parseAddOns(data?.add_ons);
  if (wanted.some((key) => current[key]?.manual)) throw new OwnerAuthError("This is already on your plan.", 409);
  const modules = effectiveModules(normalizeModules(data?.modules as Partial<OwnerModules> | null), current);
  // Paid time for something that can't work would be money for nothing.
  const kept = (key: AddOnKey) => wanted.includes(key) || ["paid", "manual"].includes(addOnPhase(current[key])) || (modules[key] && !current[key]);
  const missing = wanted.flatMap(needsOf).find((need) => !kept(need));
  if (missing) throw new OwnerAuthError(`Add ${ADD_ONS[missing].name} too. Something in your basket needs it.`, 409);
  const offer = await currentOffer(owner.uid, current, modules);
  const time = basketTime(wanted, cycle, offer, { addOns: current, modules, places });
  if (wanted.includes("branches") && time.placesAfter >= MAX_PLACES) throw new OwnerAuthError(`One account can have ${MAX_PLACES} restaurants. Contact us to add more.`, 409);
  const { total: amount, months } = quoteBasket(wanted, cycle, offer, time);
  if (seen !== undefined && seen !== amount) throw new OwnerAuthError("The price has changed. Check the new total and pay again.", 409);
  const order = await razorpay<{ id: string }>(keys, "orders", {
    amount: toPaise(amount),
    currency: "INR",
    notes: { owner: owner.uid, addOns: wanted.map((key) => ADD_ONS[key].name).join(", "), cycle, ...(offer ? { offer: offer.kind } : {}) },
    payment: COLLECT,
  });
  const saved = await getServiceClient()
    .from("platform_payments")
    .insert({ id: order.id, owner_uid: owner.uid, add_ons: wanted, months: Math.max(1, months), amount, until: time.until, starts: time.starts, places: wanted.includes("branches") ? time.placesAfter : null });
  throwIfError(saved.error);
  return { keyId: keys.keyId, orderId: order.id, amount: toPaise(amount) };
}

/** A pack of WhatsApp messages for guests' bills. */
export async function startPackPayment(owner: { uid: string; email: string }, messages: PackSize): Promise<PlanCheckout> {
  const keys = platformKeys(owner.email);
  if (!keys || !(await canPayOnline(owner.email))) throw new OwnerAuthError("Online payment isn’t available yet.", 409);
  if (await findMissedPayments(owner)) throw new OwnerAuthError("Your earlier payment has just arrived. Refresh the page.", 409);
  const pack = MESSAGE_PACKS.find((p) => p.messages === messages)!;
  const db = getServiceClient();
  const { data, error } = await db.from("users").select("add_ons").eq("uid", owner.uid).maybeSingle();
  throwIfError(error);
  if (!messagesIncluded(parseAddOns(data?.add_ons))) throw new OwnerAuthError("This needs table ordering or GST billing. Choose a plan to switch it back on.", 403);
  const order = await razorpay<{ id: string }>(keys, "orders", {
    amount: toPaise(pack.price),
    currency: "INR",
    notes: { owner: owner.uid, pack: `${pack.messages} WhatsApp messages` },
    payment: COLLECT,
  });
  const saved = await db.from("whatsapp_packs").insert({ id: order.id, owner_uid: owner.uid, messages: pack.messages, amount: pack.price });
  throwIfError(saved.error);
  return { keyId: keys.keyId, orderId: order.id, amount: toPaise(pack.price) };
}

async function ourPack(orderId: string): Promise<{ uid: string; messages: number } | null> {
  const { data, error } = await getServiceClient().from("whatsapp_packs").select("owner_uid, messages").eq("id", orderId).maybeSingle();
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  return data && { uid: String(data.owner_uid), messages: Number(data.messages) };
}

/** true: the money is in and the messages are there. */
async function settlePack(payment: RazorpayPayment): Promise<boolean> {
  const pack = payment.order_id && (await ourPack(payment.order_id));
  if (!pack) return false;
  const rupees = payment.amount / 100;
  const { data, error } = await getServiceClient().rpc("whatsapp_pack_paid", { p_order: payment.order_id, p_payment: payment.id, p_amount: rupees });
  throwIfError(error);
  if (data !== "paid" && data !== "already") {
    console.error("[pack payment not applied]", data, payment.order_id, payment.id, payment.amount);
    return false;
  }
  if (data === "paid") {
    await writeAdminAuditLog({
      actor: { uid: "razorpay", email: "razorpay" },
      action: "owner.paid_online",
      targetType: "user",
      targetId: pack.uid,
      meta: { orderId: payment.order_id, paymentId: payment.id, rupees, messages: pack.messages },
    });
    await tellPackPaid(pack.uid, { amount: rupees, id: payment.id, messages: pack.messages });
  }
  return true;
}

async function ourOrder(orderId: string): Promise<{ uid: string; addOns: AddOnKey[]; open: boolean } | null> {
  const { data, error } = await getServiceClient().from("platform_payments").select("owner_uid, add_ons, status").eq("id", orderId).maybeSingle();
  throwIfError(error);
  return data && { uid: String(data.owner_uid), addOns: data.add_ons as AddOnKey[], open: data.status === "open" };
}

/** true: the money is in and the add-ons are on. */
async function settle(payment: RazorpayPayment): Promise<boolean> {
  if (payment.status !== "captured" || !payment.order_id || payment.currency !== "INR") return false;
  const order = await ourOrder(payment.order_id);
  if (!order) return settlePack(payment);
  const { uid } = order;
  // Someone who pays without trying first still gets their free days: the
  // database starts the paid time when the trial ends.
  if (order.open) await startTrials(uid, order.addOns, true);
  const { data, error } = await getServiceClient().rpc("platform_paid", {
    p_order: payment.order_id,
    p_payment: payment.id,
    p_amount: payment.amount / 100,
  });
  throwIfError(error);
  if (data !== "paid" && data !== "already") {
    // Money is in but nothing was switched on: someone has to look.
    console.error("[platform payment not applied]", data, payment.order_id, payment.id, payment.amount);
    return false;
  }
  // Also on a repeat, in case this step failed the first time.
  await reconcilePlan(uid);
  if (data === "paid") {
    await writeAdminAuditLog({
      actor: { uid: "razorpay", email: "razorpay" },
      action: "owner.paid_online",
      targetType: "user",
      targetId: uid,
      meta: { orderId: payment.order_id, paymentId: payment.id, rupees: payment.amount / 100 },
    });
    await tellPaid(uid, { amount: payment.amount / 100, id: payment.id, addOns: order.addOns });
  }
  return true;
}

/** What Razorpay itself says about one of our orders. true: it was paid, and the add-ons are on. */
async function lookAgain(keys: PlatformKeys, orderId: string): Promise<boolean> {
  const { items } = await razorpay<{ items: RazorpayPayment[] }>(keys, `orders/${encodeURIComponent(orderId)}/payments`);
  const good = items.find((payment) => payment.status === "captured");
  return good !== undefined && good.order_id === orderId && settle(good);
}

/** The browser says it paid. Checked with Razorpay before anyone believes it. */
export async function finishPlanPayment(owner: { uid: string; email: string }, orderId: string, paymentId: string, signature: string): Promise<boolean> {
  const keys = platformKeys(owner.email);
  const order = (await ourOrder(orderId)) ?? (await ourPack(orderId));
  if (!keys || order?.uid !== owner.uid) throw new OwnerAuthError("Payment not found.", 404);
  // Forged, or signed with another of the account's secrets, which Razorpay
  // allows several of. Only its own answer about our order settles that.
  if (!validPayment(orderId, paymentId, signature, keys.keySecret)) return lookAgain(keys, orderId);
  const payment = await razorpay<RazorpayPayment>(keys, `payments/${encodeURIComponent(paymentId)}`);
  return payment.order_id === orderId && settle(payment);
}

/**
 * Asks Razorpay about this owner's recent unfinished orders, in case the page
 * was closed and Razorpay's message never reached us. true: one was paid.
 */
export async function findMissedPayments(owner: { uid: string; email: string }): Promise<boolean> {
  const keys = platformKeys(owner.email);
  if (!keys) return false;
  const unfinished = async (table: "platform_payments" | "whatsapp_packs") => {
    const { data, error } = await getServiceClient()
      .from(table)
      .select("id")
      .eq("owner_uid", owner.uid)
      .eq("status", "open")
      .gte("created_at", new Date(Date.now() - 5 * 86_400_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(5);
    if (error?.code && NOT_RUN.has(error.code)) return [];
    throwIfError(error);
    return data ?? [];
  };
  const found = await Promise.all(
    (await Promise.all([unfinished("platform_payments"), unfinished("whatsapp_packs")])).flat().map(async ({ id }) => {
      try {
        return await lookAgain(keys, String(id));
      } catch (err) {
        // The plan page must open even when Razorpay doesn't answer.
        console.error("[platform payment check]", id, err);
        return false;
      }
    }),
  );
  return found.includes(true);
}

/** Razorpay's message. false: not from them. */
export async function platformMessage(raw: string, signature: string): Promise<boolean> {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret || !validWebhook(raw, signature, secret)) return false;
  const event = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: RazorpayPayment } } };
  const payment = event.payload?.payment?.entity;
  if (payment && ["payment.captured", "order.paid"].includes(event.event ?? "")) await settle(payment);
  return true;
}
