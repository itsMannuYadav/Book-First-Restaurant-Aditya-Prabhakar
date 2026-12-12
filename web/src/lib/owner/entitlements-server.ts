import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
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
  AddOnStates,
  ModulePreset,
  OwnerModules,
} from "@/types";

/**
 * Mirror an owner's module access everywhere it is read: their custom claims
 * (proxy + rules), their restaurants (public page / ordering switches) and
 * their staff (each staff member's modules are role ∩ owner).
 */
export async function syncOwnerModules(
  uid: string,
  modules: OwnerModules,
  preset: ModulePreset,
  timestamp: string = nowIso(),
): Promise<void> {
  try {
    await getAdminAuth().setCustomUserClaims(uid, { modules, preset });
  } catch (err) {
    // Firestore stays the source of truth; rules fall back to a user-doc read.
    console.error("[entitlements] setCustomUserClaims failed", err);
  }

  const db = getAdminDb();
  const [restaurants, staff] = await Promise.all([
    db.collection(COLLECTIONS.restaurants).where("ownerId", "==", uid).get(),
    db.collection(COLLECTIONS.staff).where("ownerId", "==", uid).get(),
  ]);
  if (restaurants.empty && staff.empty) return;

  const batch = db.batch();
  for (const doc of restaurants.docs) {
    const update: Record<string, unknown> = {
      menuPublicEnabled: modules.menu,
      updatedAt: timestamp,
    };
    // Revoking orders must also switch live ordering off; this only ever
    // flips true -> false (owners re-enable it themselves under Restaurant).
    if (!modules.orders) update.orderingEnabled = false;
    batch.update(doc.ref, update);
  }
  for (const doc of staff.docs) {
    const role = doc.data().role;
    if (!isStaffRole(role)) continue;
    batch.update(doc.ref, {
      modules: staffModules(role, modules),
      updatedAt: timestamp,
    });
  }
  await batch.commit();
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
  const ref = getAdminDb().collection(COLLECTIONS.users).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("Owner profile not found.");
  const data = snap.data() ?? {};
  return {
    ref,
    data,
    modules: normalizeModules(data.modules as Partial<OwnerModules> | undefined),
    addOns: parseAddOns(data.addOns),
  };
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
    await owner.ref.update({
      modules: next,
      modulePreset: preset,
      modulesUpdatedAt: timestamp,
      modulesUpdatedBy: "plan",
      updatedAt: timestamp,
    });
    await syncOwnerModules(uid, next, preset, timestamp);
  }
  return {
    modules: next,
    addOns: owner.addOns,
    accountStatus: String(owner.data.accountStatus ?? "active"),
    now: timestamp,
  };
}

/** Start the free trial for each add-on that has never had one. */
export async function startTrials(uid: string, keys: AddOnKey[]): Promise<PlanState> {
  const owner = await loadOwner(uid);
  const ends = new Date(Date.now() + TRIAL_DAYS * 86_400_000).toISOString();
  const patch: Record<string, unknown> = {};
  for (const key of keys) {
    const state = owner.addOns[key];
    if (state?.trialEndsAt || state?.paidUntil || state?.manual) continue;
    // Owners already given this module by the admin don't need a trial.
    if (!state && owner.modules[key]) continue;
    patch[`addOns.${key}.trialEndsAt`] = ends;
  }
  if (Object.keys(patch).length) {
    patch.updatedAt = nowIso();
    await owner.ref.update(patch);
  }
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
  const patch: Record<string, unknown> = { updatedAt: timestamp };
  for (const key of keys) {
    patch[`addOns.${key}.requestedAt`] = timestamp;
    patch[`addOns.${key}.requestedCycle`] = cycle;
  }
  await owner.ref.update(patch);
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
  await owner.ref.update({
    [`addOns.${key}.paidUntil`]: until.toISOString(),
    [`addOns.${key}.requestedAt`]: FieldValue.delete(),
    [`addOns.${key}.requestedCycle`]: FieldValue.delete(),
    updatedAt: nowIso(),
  });
  return reconcilePlan(uid);
}

/**
 * Admin turned modules on or off by hand: record it on the add-on so the
 * trial/payment reconcile doesn't undo the admin's choice.
 */
export function manualAddOnPatch(
  before: OwnerModules,
  after: OwnerModules,
  addOns: AddOnStates,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const now = nowIso();
  for (const key of ADD_ON_KEYS) {
    if (before[key] === after[key]) continue;
    if (after[key]) {
      patch[`addOns.${key}.manual`] = true;
    } else {
      patch[`addOns.${key}.manual`] = false;
      patch[`addOns.${key}.paidUntil`] = null;
      const trial = addOns[key]?.trialEndsAt;
      if (trial && Date.parse(trial) > Date.now()) {
        patch[`addOns.${key}.trialEndsAt`] = now;
      }
    }
  }
  return patch;
}
