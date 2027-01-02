"use client";

import { BRAND } from "@/constants/brand";
import { loadPayWindow, payInWindow } from "@/features/menu-public/lib/razorpay-window";
import { getAccessToken } from "@/lib/supabase/client";
import { syncSessionCookie } from "@/lib/supabase/session";
import { ownerFetch } from "@/lib/owner/api-client";
import type { GuestMessages, PackSize } from "@/constants/guest-messages";
import type { Offer } from "@/constants/offers";
import type { BillingCycle } from "@/constants/plan";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";

export type PlanState = {
  modules: OwnerModules;
  addOns: AddOnStates;
  accountStatus: string;
  now: string;
  /** Owners can pay here, instead of asking the team for a payment link. */
  online?: boolean;
  /** What a first payment gets right now. */
  offer?: Offer | null;
  /** null: reminders aren't set up. */
  reminders?: ReminderSettings | null;
  /** Bills sent to guests on WhatsApp. null: not set up. */
  messages?: GuestMessages | null;
};

export type ReminderSettings = { email: boolean | null; whatsapp: { number: string | null } | null };

let asking: Promise<PlanState> | null = null;

/** Several parts of a page ask at once when it opens: they share one answer. */
export function fetchPlan(): Promise<PlanState> {
  asking ??= ownerFetch<PlanState>("/api/owner/plan").finally(() => {
    asking = null;
  });
  return asking;
}

export function saveReminders(settings: { email: boolean; whatsapp: string | null }): Promise<ReminderSettings | null> {
  return ownerFetch("/api/owner/plan", { method: "POST", body: JSON.stringify({ action: "reminders", ...settings }) });
}

export function startTrial(addOns: AddOnKey[]): Promise<PlanState> {
  return ownerFetch<PlanState>("/api/owner/plan", {
    method: "POST",
    body: JSON.stringify({ action: "trial", addOns }),
  });
}

export function requestActivation(
  addOns: AddOnKey[],
  cycle: BillingCycle,
): Promise<PlanState> {
  return ownerFetch<PlanState>("/api/owner/plan", {
    method: "POST",
    body: JSON.stringify({ action: "request", addOns, cycle }),
  });
}

type PayStep = (step: "window" | "checking") => void;

/**
 * Opens Razorpay. null: closed without paying. false: paid, still being
 * confirmed. `total` is the amount on the owner's screen; `onStep` lets the
 * page clear itself out of the way of Razorpay's window.
 */
export async function payOnline(
  input: { addOns: AddOnKey[]; cycle: BillingCycle; total: number; places?: number; description: string; email?: string },
  onStep: PayStep,
): Promise<boolean | null> {
  const { addOns, cycle, total, places, description, email } = input;
  return payFor({ action: "pay", addOns, cycle, total, places }, description, email, onStep);
}

/** The same, for a pack of WhatsApp messages. */
export const payForPack = (messages: PackSize, email: string | undefined, onStep: PayStep) =>
  payFor({ action: "pack", messages }, `${messages} WhatsApp messages`, email, onStep);

async function payFor(body: object, description: string, email: string | undefined, onStep: PayStep): Promise<boolean | null> {
  const order = await ownerFetch<{ keyId: string; orderId: string; amount: number }>("/api/owner/plan", { method: "POST", body: JSON.stringify(body) });
  await loadPayWindow();
  onStep("window");
  const paid = await payInWindow({ ...order, name: BRAND.name, description, email, color: "#cf4308" });
  if (!paid) return null;
  onStep("checking");
  try {
    const result = await ownerFetch<{ paid: boolean }>("/api/owner/plan", {
      method: "POST",
      body: JSON.stringify({ action: "verify", orderId: order.orderId, paymentId: paid.id, signature: paid.signature }),
    });
    return result.paid;
  } catch {
    // The money has gone: Razorpay's own message will switch the add-ons on.
    return false;
  }
}

export function modulesDiffer(a: OwnerModules, b: OwnerModules): boolean {
  return (Object.keys(a) as Array<keyof OwnerModules>).some((k) => a[k] !== b[k]);
}

/** Modules are read live from the database; refresh the proxy's hint cookie. */
export async function refreshClaims(): Promise<void> {
  const token = await getAccessToken();
  if (token) await syncSessionCookie(token);
}
