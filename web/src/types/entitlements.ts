/**
 * Per-owner module access. An owner's account carries capability flags that
 * the admin sets; the dashboard nav, route guards, `proxy.ts`, and database row level security
 * rules all read from the same shape. Add a key here to introduce a new module.
 */
export type ModuleKey =
  | "menu"
  | "orders"
  | "billing"
  | "staff"
  | "khata"
  | "customers"
  | "stock"
  | "reports"
  | "branches"
  | "recipes"
  | "kitchen"
  | "bookings"
  | "online";

export type OwnerModules = Record<ModuleKey, boolean>;

/** Named bundles the admin picks from. `custom` = hand-tuned flags. */
export type ModulePreset =
  | "core"
  | "menu_only"
  | "billing_only"
  | "full"
  | "custom";

/** Paid add-ons. The menu is free and always on. */
export type AddOnKey = Exclude<ModuleKey, "menu">;

/**
 * Where an owner stands with one add-on. It is on while any of: the admin
 * switched it on by hand, the free trial is running, or it is paid up.
 */
export interface AddOnState {
  /** Set once, when the owner starts the free trial. */
  trialEndsAt?: string | null;
  paidUntil?: string | null;
  /** Turned on by the admin regardless of trial / payment. */
  manual?: boolean;
  /** Owner asked to pay & keep it; cleared when marked paid. */
  requestedAt?: string | null;
  requestedCycle?: "monthly" | "halfyear" | null;
  /** `branches` only: how many restaurants on top of the first are paid for. */
  places?: number;
}

export type AddOnStates = Partial<Record<AddOnKey, AddOnState>>;
