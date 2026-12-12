"use client";

import { auth } from "@/lib/firebase/client";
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

/** New modules live in the ID token's claims: fetch a fresh token. */
export async function refreshClaims(): Promise<void> {
  await auth?.currentUser?.getIdToken(true);
}
