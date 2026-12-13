import { getServiceClient } from "@/lib/supabase/server";
import { throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import { detectPreset, normalizeModules } from "@/constants/modules";
import {
  ADD_ON_KEYS,
  TRIAL_DAYS,
  addOnPhase,
  parseAddOns,
  type BillingCycle,
} from "@/constants/plan";
import { isStaffRole, staffModules } from "@/constants/staff";
import type {
  AddOnKey,
  AddOnState,
  AddOnStates,
  ModulePreset,
  OwnerModules,
} from "@/types";

/**
 * Mirror an owner's module access everywhere it is read: their restaurants
 * (public page / ordering switches) and their staff (each staff member's
 * modules are role ∩ owner). The owner's own access is read live from the
 * users row, so there are no token claims to refresh.
 */
export async function syncOwnerModules(
  uid: string,
  modules: OwnerModules,
  _preset: ModulePreset,
  timestamp: string = nowIso(),
): Promise<void> {
  const db = getServiceClient();

  const restaurantPatch: Record<string, unknown> = {
    menu_public_enabled: modules.menu,
    updated_at: timestamp,
  };
  // Revoking orders must also switch live ordering off; this only ever
  // flips true -> false (owners re-enable it themselves under Restaurant).
  if (!modules.orders) restaurantPatch.ordering_enabled = false;
  const restaurants = await db
    .from("restaurants")
    .update(restaurantPatch)
    .eq("owner_id", uid);
  throwIfError(restaurants.error);

  const { data: staff, error } = await db
    .from("staff")
    .select("id, role")
    .eq("owner_id", uid);
  throwIfError(error);
  for (const row of staff ?? []) {
    if (!isStaffRole(row.role)) continue;
    const res = await db
      .from("staff")
      .update({ modules: staffModules(row.role, modules), updated_at: timestamp })
      .eq("id", row.id);
    throwIfError(res.error);
  }
}

/**
 * Modules after applying add-on trials and payments. An add-on with no
 * stored state keeps whatever the admin set (grandfathered owners).
 */
export function effectiveModules(
  current: OwnerModules,
  addOns: AddOnStates,
  nowMs: number = Date.now(),
): OwnerModules {
  const next: OwnerModules = { ...current, menu: true };
  for (const key of ADD_ON_KEYS) {
    const state = addOns[key];
    if (!state) continue;
    const phase = addOnPhase(state, nowMs);
    next[key] = phase === "trial" || phase === "paid" || phase === "manual";
  }
  return next;
}

export type PlanState = {
  modules: OwnerModules;
  addOns: AddOnStates;
  accountStatus: string;
  now: string;
};

async function loadOwner(uid: string) {
  const { data, error } = await getServiceClient()
    .from("users")
    .select("modules, add_ons, account_status")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new Error("Owner profile not found.");
  return {
    accountStatus: String(data.account_status ?? "active"),
    modules: normalizeModules(data.modules as Partial<OwnerModules> | null),
    addOns: parseAddOns(data.add_ons),
  };
}

/** Merge a change into one add-on; `undefined` values remove that field. */
function patchAddOn(
  addOns: AddOnStates,
  key: AddOnKey,
  patch: Partial<Record<keyof AddOnState, unknown>>,
): AddOnStates {
  const state: Record<string, unknown> = { ...(addOns[key] ?? {}) };
  for (const [field, value] of Object.entries(patch)) {
    if (value === undefined) delete state[field];
    else state[field] = value;
  }
  return { ...addOns, [key]: state as AddOnState };
}

async function saveAddOns(uid: string, addOns: AddOnStates): Promise<void> {
  const { error } = await getServiceClient()
    .from("users")
    .update({ add_ons: addOns, updated_at: nowIso() })
    .eq("uid", uid);
  throwIfError(error);
}

function sameModules(a: OwnerModules, b: OwnerModules): boolean {
  return (Object.keys(a) as Array<keyof OwnerModules>).every((k) => a[k] === b[k]);
}

/** Expire finished trials / lapsed payments and push any change out. */
export async function reconcilePlan(uid: string): Promise<PlanState> {
  const owner = await loadOwner(uid);
  const next = effectiveModules(owner.modules, owner.addOns);
  const timestamp = nowIso();
  if (!sameModules(next, owner.modules)) {
    const preset = detectPreset(next);
    const { error } = await getServiceClient()
      .from("users")
      .update({
        modules: next,
        module_preset: preset,
        modules_updated_at: timestamp,
        modules_updated_by: "plan",
        updated_at: timestamp,
      })
      .eq("uid", uid);
    throwIfError(error);
    await syncOwnerModules(uid, next, preset, timestamp);
  }
  return {
    modules: next,
    addOns: owner.addOns,
    accountStatus: owner.accountStatus,
    now: timestamp,
  };
}

/** Start the free trial for each add-on that has never had one. */
export async function startTrials(uid: string, keys: AddOnKey[]): Promise<PlanState> {
  const owner = await loadOwner(uid);
  const ends = new Date(Date.now() + TRIAL_DAYS * 86_400_000).toISOString();
  let addOns = owner.addOns;
  let changed = false;
  for (const key of keys) {
    const state = owner.addOns[key];
    if (state?.trialEndsAt || state?.paidUntil || state?.manual) continue;
    // Owners already given this module by the admin don't need a trial.
    if (!state && owner.modules[key]) continue;
    addOns = patchAddOn(addOns, key, { trialEndsAt: ends });
    changed = true;
  }
  if (changed) await saveAddOns(uid, addOns);
  return reconcilePlan(uid);
}

/** Owner asks to pay for and keep these add-ons; the team follows up. */
export async function requestActivation(
  uid: string,
  keys: AddOnKey[],
  cycle: BillingCycle,
): Promise<PlanState> {
  const owner = await loadOwner(uid);
  const timestamp = nowIso();
  let addOns = owner.addOns;
  for (const key of keys) {
    addOns = patchAddOn(addOns, key, { requestedAt: timestamp, requestedCycle: cycle });
  }
  await saveAddOns(uid, addOns);
  return reconcilePlan(uid);
}

/** Admin: record a payment, extending from today or from the current paid date. */
export async function markAddOnPaid(
  uid: string,
  key: AddOnKey,
  months: number,
): Promise<PlanState> {
  const owner = await loadOwner(uid);
  const current = owner.addOns[key]?.paidUntil;
  const from = Math.max(Date.now(), current ? Date.parse(current) : 0);
  const until = new Date(from);
  until.setMonth(until.getMonth() + months);
  await saveAddOns(
    uid,
    patchAddOn(owner.addOns, key, {
      paidUntil: until.toISOString(),
      requestedAt: undefined,
      requestedCycle: undefined,
    }),
  );
  return reconcilePlan(uid);
}

/**
 * Admin turned modules on or off by hand: record it on the add-on so the
 * trial/payment reconcile doesn't undo the admin's choice. Returns the new
 * add-on states, or null when nothing changed.
 */
export function manualAddOnPatch(
  before: OwnerModules,
  after: OwnerModules,
  addOns: AddOnStates,
): AddOnStates | null {
  let next = addOns;
  let changed = false;
  const now = nowIso();
  for (const key of ADD_ON_KEYS) {
    if (before[key] === after[key]) continue;
    changed = true;
    if (after[key]) {
      next = patchAddOn(next, key, { manual: true });
    } else {
      const trial = addOns[key]?.trialEndsAt;
      next = patchAddOn(next, key, {
        manual: false,
        paidUntil: null,
        ...(trial && Date.parse(trial) > Date.now() ? { trialEndsAt: now } : {}),
      });
    }
  }
  return changed ? next : null;
}
