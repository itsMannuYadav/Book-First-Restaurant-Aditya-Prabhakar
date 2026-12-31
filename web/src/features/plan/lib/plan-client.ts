"use client";

import { BRAND } from "@/constants/brand";
import { payInWindow } from "@/features/menu-public/lib/razorpay-window";
import { getAccessToken } from "@/lib/supabase/client";
import { syncSessionCookie } from "@/lib/supabase/session";
import { ownerFetch } from "@/lib/owner/api-client";
import type { BillingCycle } from "@/constants/plan";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";

export type PlanState = {
  modules: OwnerModules;
  addOns: AddOnStates;
  accountStatus: string;
  now: string;
  /** Owners can pay here, instead of asking the team for a payment link. */
  online?: boolean;
};

export function fetchPlan(): Promise<PlanState> {
  return ownerFetch<PlanState>("/api/owner/plan");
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

/** Opens Razorpay. null: closed without paying. false: paid, still being confirmed. */
export async function payOnline(addOns: AddOnKey[], cycle: BillingCycle, description: string, email?: string): Promise<boolean | null> {
  const order = await ownerFetch<{ keyId: string; orderId: string; amount: number }>("/api/owner/plan", {
    method: "POST",
    body: JSON.stringify({ action: "pay", addOns, cycle }),
  });
  const paid = await payInWindow({ ...order, name: BRAND.name, description, email });
  if (!paid) return null;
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
