import { getServiceClient } from "@/lib/supabase/server";
import { throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import { detectPreset, isNewerExtra, normalizeModules } from "@/constants/modules";
import {
  ADD_ON_KEYS,
  ADD_ONS,
  addOnPhase,
  effectiveModules,
  MAX_PLACES,
  needsOf,
  paidTime,
  parseAddOns,
  placesAllowed,
  switchedOn,
  trialEnd,
  trialUnused,
  withNeeds,
  type BillingCycle,
} from "@/constants/plan";
import { OwnerAuthError } from "@/lib/owner/auth";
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
  /** Restaurants the plan covers, the first included. */
  places: number = modules.branches ? MAX_PLACES : 1,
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
  // Restaurants the plan doesn't cover take no orders. Their menus stay up.
  if (modules.orders && places < MAX_PLACES) {
    const all = await db.from("restaurants").select("id").eq("owner_id", uid).order("branch_number");
    throwIfError(all.error);
    const closed = (all.data ?? []).slice(places).map((row) => String(row.id));
    if (closed.length) throwIfError((await db.from("restaurants").update({ ordering_enabled: false }).in("id", closed)).error);
  }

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

export type PlanState = {
  modules: OwnerModules;
  addOns: AddOnStates;
  accountStatus: string;
  now: string;
};

async function loadOwner(uid: string) {
  const { data, error } = await getServiceClient()
    .from("users")
    .select("modules, add_ons, account_status, updated_at")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new Error("Owner profile not found.");
  const raw = data.modules as Partial<OwnerModules> | null;
  const older = ADD_ON_KEYS.filter((key) => isNewerExtra(key) && typeof raw?.[key] !== "boolean");
  return {
    accountStatus: String(data.account_status ?? "active"),
    ...(older.length ? await keepOlder(uid, older, normalizeModules(raw), parseAddOns(data.add_ons)) : { modules: normalizeModules(raw), addOns: parseAddOns(data.add_ons) }),
    /** Written down with the next change, so it is worked out once. */
    older: older.length > 0,
    updatedAt: String(data.updated_at ?? ""),
  };
}

/**
 * Owners from before the newer extras had prices keep them exactly as long as
 * what they came with: to the end of that trial or of the time paid for, or
 * for good when we switched it on ourselves.
 */
async function keepOlder(uid: string, keys: AddOnKey[], flags: OwnerModules, states: AddOnStates) {
  const modules = { ...flags };
  const addOns = { ...states };
  const on = effectiveModules(flags, states);
  for (const key of keys) {
    const root = needsOf(key)[0];
    if (!root) continue;
    modules[key] = on[root];
    const from = states[root];
    if (!addOns[key] && from && ["trial", "paid", "manual"].includes(addOnPhase(from))) {
      addOns[key] = { trialEndsAt: from.trialEndsAt, paidUntil: from.paidUntil, manual: from.manual };
    }
  }
  if (keys.includes("branches")) {
    const { count, error } = await getServiceClient().from("restaurants").select("id", { count: "exact", head: true }).eq("owner_id", uid);
    throwIfError(error);
    modules.branches = (count ?? 0) > 1;
  }
  return { modules, addOns };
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

/**
 * Read, change and save the add-ons, only if nobody else saved in between
 * (a payment and a trial request arriving together must both survive).
 * `change` returns null when there is nothing to do.
 */
async function changeAddOns(
  uid: string,
  change: (owner: Awaited<ReturnType<typeof loadOwner>>) => AddOnStates | null,
): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const owner = await loadOwner(uid);
    const addOns = change(owner);
    if (!addOns) return;
    const { data, error } = await getServiceClient()
      .from("users")
      .update({ add_ons: addOns, ...(owner.older ? { modules: owner.modules } : {}), updated_at: nowIso() })
      .eq("uid", uid)
      .eq("updated_at", owner.updatedAt)
      .select("uid");
    throwIfError(error);
    if (data?.length) return;
  }
  throw new OwnerAuthError("Your plan was just changed. Refresh and try again.", 409);
}

function sameModules(a: OwnerModules, b: OwnerModules): boolean {
  return (Object.keys(a) as Array<keyof OwnerModules>).every((k) => a[k] === b[k]);
}

/** Expire finished trials / lapsed payments and push any change out. */
export async function reconcilePlan(uid: string): Promise<PlanState> {
  const owner = await loadOwner(uid);
  // What is switched on is kept apart from what works: an extra without the one
  // it needs comes back by itself when that one does.
  const flags = { ...switchedOn(owner.modules, owner.addOns), menu: true };
  const next = effectiveModules(flags, owner.addOns);
  const timestamp = nowIso();
  if (owner.older || !sameModules(flags, owner.modules)) {
    const preset = detectPreset(next);
    const { error } = await getServiceClient()
      .from("users")
      .update({
        modules: flags,
        ...(owner.older ? { add_ons: owner.addOns } : {}),
        module_preset: preset,
        modules_updated_at: timestamp,
        modules_updated_by: "plan",
        updated_at: timestamp,
      })
      .eq("uid", uid);
    throwIfError(error);
    await syncOwnerModules(uid, next, preset, timestamp, placesAllowed(next, owner.addOns));
  }
  return {
    modules: next,
    addOns: owner.addOns,
    accountStatus: owner.accountStatus,
    now: timestamp,
  };
}

/**
 * Start the free trial for each add-on that has never had one, and for
 * whatever it needs. `paidFor`: a payment came in, so nothing is refused.
 */
export async function startTrials(uid: string, keys: AddOnKey[], paidFor = false): Promise<PlanState> {
  const ends = trialEnd();
  await changeAddOns(uid, (owner) => {
    const on = effectiveModules(owner.modules, owner.addOns);
    let next: AddOnStates | null = null;
    for (const key of withNeeds(keys)) {
      // Owners already given this module by the admin don't need a trial.
      if (on[key] || !trialUnused(owner.addOns[key], owner.modules[key])) {
        if (!on[key] && !paidFor && !keys.includes(key)) throw new OwnerAuthError(`This needs ${ADD_ONS[key].name}, and its free trial has ended. Add ${ADD_ONS[key].name} first.`, 409);
        continue;
      }
      next = patchAddOn(next ?? owner.addOns, key, { trialEndsAt: ends });
    }
    return next;
  });
  return reconcilePlan(uid);
}

/** Owner asks to pay for and keep these add-ons; the team follows up. */
export async function requestActivation(
  uid: string,
  keys: AddOnKey[],
  cycle: BillingCycle,
): Promise<PlanState> {
  const timestamp = nowIso();
  await changeAddOns(uid, (owner) =>
    keys.reduce(
      (all, key) => patchAddOn(all, key, { requestedAt: timestamp, requestedCycle: cycle }),
      owner.addOns,
    ),
  );
  return reconcilePlan(uid);
}

/** Admin: record a payment. Like paying online, it starts after the free days, and ends with everything else when that is later. */
export async function markAddOnPaid(
  uid: string,
  key: AddOnKey,
  months: number,
): Promise<PlanState> {
  await changeAddOns(uid, (owner) => {
    const state = owner.addOns[key];
    const { from, until } = paidTime(state, owner.modules[key], months);
    return patchAddOn(owner.addOns, key, {
      ...(trialUnused(state, owner.modules[key]) ? { trialEndsAt: from } : {}),
      ...(key === "branches" ? { places: state?.places ?? 1 } : {}),
      paidUntil: until,
      requestedAt: undefined,
      requestedCycle: undefined,
    });
  });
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
