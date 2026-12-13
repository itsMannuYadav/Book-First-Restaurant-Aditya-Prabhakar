"use client";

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

export function modulesDiffer(a: OwnerModules, b: OwnerModules): boolean {
  return (Object.keys(a) as Array<keyof OwnerModules>).some((k) => a[k] !== b[k]);
}

/** Modules are read live from the database; refresh the proxy's hint cookie. */
export async function refreshClaims(): Promise<void> {
  const token = await getAccessToken();
  if (token) await syncSessionCookie(token);
}
