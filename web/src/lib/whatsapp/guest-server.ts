import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { FREE_PER_MONTH, messagesIncluded, trialSince, type GuestMessages, type MessageUse } from "@/constants/guest-messages";
import { parseAddOns } from "@/constants/plan";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import { sendWhatsApp, WhatsAppRefused } from "@/lib/reminders/channels";
import { guestBillNotice } from "@/lib/reminders/whatsapp-notices";
import { mapBillRow } from "@/lib/supabase/bills";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import type { AddOnStates, Bill } from "@/types";

/** 20270113000000_guest_whatsapp.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);
const INDIA = /^91[6-9]\d{9}$/;

/** Delivery reports are needed too: only delivered messages count. */
export const guestMessagesOn = () =>
  Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_GUEST_PHONE_ID && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);

const allowance = (addOns: AddOnStates) => ({ p_free: messagesIncluded(addOns) ? FREE_PER_MONTH : 0, p_since: trialSince(addOns) });

async function addOnsOf(uid: string): Promise<AddOnStates> {
  const { data, error } = await getServiceClient().from("users").select("add_ons").eq("uid", uid).maybeSingle();
  throwIfError(error);
  return parseAddOns(data?.add_ons);
}

type Left = { free: number; pack: number; month: number; spent: number };

/** null: not set up on the server yet. */
async function left(uid: string, addOns: AddOnStates): Promise<Left | null> {
  if (!guestMessagesOn()) return null;
  const { data, error } = await getServiceClient().rpc("whatsapp_left", { p_owner: uid, ...allowance(addOns) });
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  return data as Left;
}

/** For the Plan page. */
export async function guestMessages(uid: string, addOns: AddOnStates, canBill: boolean): Promise<GuestMessages | null> {
  const have = await left(uid, addOns);
  if (!have) return null;
  const { data, error } = await getServiceClient()
    .from("whatsapp_messages")
    .select("id, created_at, phone_end, source, state")
    .eq("owner_uid", uid)
    .order("created_at", { ascending: false })
    .limit(20);
  throwIfError(error);
  return {
    included: messagesIncluded(addOns),
    canBill,
    free: have.free,
    pack: have.pack,
    month: have.month,
    spent: Number(have.spent),
    history: (data ?? []).map((row) => ({ id: row.id, at: row.created_at, phoneEnd: row.phone_end, source: row.source, state: row.state })),
  };
}

/** How many this account can still send. null: it can't use this at all. */
export async function messagesLeft(actor: OwnerActor): Promise<number | null> {
  const addOns = await addOnsOf(actor.accountUid);
  if (!messagesIncluded(addOns)) return null;
  const have = await left(actor.accountUid, addOns);
  return have && have.free + have.pack;
}

/** For our team: this month's sending by owner. null: its SQL hasn't run. */
export async function messageUse(): Promise<MessageUse[] | null> {
  const { data, error } = await getServiceClient().rpc("whatsapp_use");
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  return (data as MessageUse[]).map((row) => ({ ...row, bought: Number(row.bought) }));
}

/** Sends a bill to a guest who agreed to get it. Returns how many messages are left. */
export async function sendGuestBill(actor: OwnerActor, billId: string, phone: string): Promise<number> {
  if (!guestMessagesOn()) throw new OwnerAuthError("Sending bills isn’t available yet.", 409);
  if (!actor.approved) throw new OwnerAuthError("This opens once our team approves your account.", 403);
  // Meta charges far more for other countries.
  const to = normalizeWhatsApp(phone);
  if (!to || !INDIA.test(to)) throw new OwnerAuthError("Enter a 10-digit Indian mobile number.", 422);

  const db = getServiceClient();
  const found = await db.from("bills").select("*").eq("id", billId).eq("owner_id", actor.accountUid).maybeSingle();
  throwIfError(found.error);
  const bill = found.data ? mapBillRow(found.data) : null;
  if (!bill || (actor.staff && bill.restaurantId !== actor.staff.restaurantId)) throw new OwnerAuthError("Bill not found.", 404);
  if (bill.status !== "finalized" && bill.status !== "paid") throw new OwnerAuthError("Only a finished bill can be sent.", 409);

  const addOns = await addOnsOf(actor.accountUid);
  if (!messagesIncluded(addOns)) throw new OwnerAuthError("This needs table ordering or GST billing. Choose a plan to switch it back on.", 403);

  const link = randomBytes(18).toString("base64url");
  const taken = await db.rpc("whatsapp_take", {
    p_owner: actor.accountUid,
    p_restaurant: bill.restaurantId,
    p_bill: bill.id,
    p_phone: to,
    p_link: link,
    ...allowance(addOns),
  });
  throwIfError(taken.error);
  const answer = taken.data as { result: "taken" | "empty" | "stopped" | "repeat"; id: string; left: number };
  if (answer.result === "empty") throw new OwnerAuthError("No WhatsApp messages left. The owner can buy more on the Plan page.", 409);
  if (answer.result === "stopped") throw new OwnerAuthError("This guest asked for no more messages.", 409);
  if (answer.result === "repeat") throw new OwnerAuthError("This bill was just sent to this number.", 409);

  try {
    await sendWhatsApp(to, guestBillNotice(bill, link), { from: process.env.WHATSAPP_GUEST_PHONE_ID, ref: answer.id });
  } catch (err) {
    console.error("[guest bill]", answer.id, err instanceof Error ? err.message : err);
    // Without a clear no it may still arrive, so it stays counted until the delivery report.
    if (!(err instanceof WhatsAppRefused)) throw new OwnerAuthError("WhatsApp is slow to answer. Ask the guest if the bill came before sending again.", 502);
    await markMessage(answer.id, "failed");
    throw new OwnerAuthError("WhatsApp didn’t take this message. It was not counted.", 502);
  }
  return answer.left;
}

async function markMessage(id: string, state: "delivered" | "failed"): Promise<void> {
  const { error } = await getServiceClient().from("whatsapp_messages").update({ state }).eq("id", id).eq("state", "sent");
  throwIfError(error);
}

type Change = {
  metadata?: { phone_number_id?: string };
  statuses?: Array<{ status?: string; biz_opaque_callback_data?: string }>;
  messages?: Array<{ from?: string; text?: { body?: string }; button?: { text?: string } }>;
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** WhatsApp's reports and guests' replies. false: not from Meta. */
export async function guestWhatsAppEvent(raw: string, signature: string): Promise<boolean> {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return false;
  const given = Buffer.from(signature);
  const right = Buffer.from(`sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`);
  if (given.length !== right.length || !timingSafeEqual(given, right)) return false;

  const event = JSON.parse(raw) as { entry?: Array<{ changes?: Array<{ value?: Change }> }> };
  for (const { value } of (event.entry ?? []).flatMap((entry) => entry.changes ?? [])) {
    // Another app uses the same WhatsApp account.
    if (!value || value.metadata?.phone_number_id !== process.env.WHATSAPP_GUEST_PHONE_ID) continue;
    for (const { status, biz_opaque_callback_data: id } of value.statuses ?? []) {
      if (!id || !UUID.test(id)) continue;
      if (status === "delivered" || status === "read") await markMessage(id, "delivered");
      if (status === "failed") await markMessage(id, "failed");
    }
    for (const { from, text, button } of value.messages ?? []) {
      if (!from || !/^\s*stop\W*$/i.test(text?.body ?? button?.text ?? "")) continue;
      const { error } = await getServiceClient().from("whatsapp_stops").upsert({ phone: from }, { onConflict: "phone", ignoreDuplicates: true });
      throwIfError(error);
    }
  }
  return true;
}

/** The bill behind a link we sent, without the guest's own details: links get forwarded. */
export async function billByLink(link: string): Promise<Bill | null> {
  if (!/^[\w-]{24}$/.test(link)) return null;
  const db = getServiceClient();
  const message = await db.from("whatsapp_messages").select("bill_id").eq("link", link).maybeSingle();
  if (message.error?.code && NOT_RUN.has(message.error.code)) return null;
  throwIfError(message.error);
  if (!message.data) return null;
  const { data, error } = await db.from("bills").select("*").eq("id", message.data.bill_id).maybeSingle();
  throwIfError(error);
  if (!data) return null;
  const bill = mapBillRow(data);
  return { ...bill, customerName: undefined, customerPhone: undefined, customerGstin: undefined, notes: undefined, restaurantSnapshot: { ...bill.restaurantSnapshot, upiId: undefined } };
}
