import type { AddOnKey, ModuleKey, ModulePreset, OwnerModules } from "@/types";
import { ADD_ONS, ADD_ON_KEYS } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";

/** Every module key, in display order. Extend this to add a module. */
export const MODULE_KEYS = ["menu", ...ADD_ON_KEYS] as const;

export const MODULE_LABELS = {
  menu: "Menu & public page",
  ...Object.fromEntries(ADD_ON_KEYS.map((key) => [key, ADD_ONS[key].name])),
} as Record<ModuleKey, string>;

export const MODULE_DESCRIPTIONS = {
  menu: "Restaurant profile, categories, menu items, themes, QR code, and the public /m page.",
  ...Object.fromEntries(ADD_ON_KEYS.map((key) => [key, ADD_ONS[key].tagline])),
} as Record<ModuleKey, string>;

const only = (...on: ModuleKey[]) => Object.fromEntries(MODULE_KEYS.map((key) => [key, on.includes(key)])) as OwnerModules;

/** Preset -> concrete flags. `custom` is derived, never stored as a preset target. */
export const MODULE_PRESETS: Record<
  Exclude<ModulePreset, "custom">,
  OwnerModules
> = {
  core: only("menu", "orders"),
  menu_only: only("menu"),
  billing_only: only("billing"),
  full: only(...MODULE_KEYS),
};

export const PRESET_LABELS: Record<ModulePreset, string> = {
  core: "Menu + Orders",
  menu_only: "Free menu",
  billing_only: "Billing only",
  full: "Full (everything)",
  custom: "Custom",
};

/** Compact labels for tight spots (table cells, chips). */
export const PRESET_SHORT: Record<ModulePreset, string> = {
  core: "Menu+Orders",
  menu_only: "Menu",
  billing_only: "Billing",
  full: "Full",
  custom: "Custom",
};

/**
 * Fallback for legacy owners whose user doc has no `modules` field — they
 * signed up when Menu + Orders was the default, so they keep it.
 */
export const DEFAULT_MODULES: OwnerModules = MODULE_PRESETS.core;
export const DEFAULT_PRESET: ModulePreset = "core";

/** What every new signup gets: the free QR menu. Add-ons come from the Plan page. */
export const FREE_MODULES: OwnerModules = MODULE_PRESETS.menu_only;
export const FREE_PRESET: ModulePreset = "menu_only";

/** Dashboard routes and the module each one belongs to. Untagged routes are always allowed. */
export const ROUTE_MODULE: Array<{ prefix: string; module: ModuleKey }> = [
  { prefix: ROUTES.billing, module: "billing" },
  { prefix: ROUTES.reports, module: "billing" },
  { prefix: ROUTES.tables, module: "orders" },
  { prefix: ROUTES.orders, module: "orders" },
  { prefix: ROUTES.stock, module: "stock" },
  { prefix: ROUTES.customers, module: "customers" },
  { prefix: ROUTES.cash, module: "khata" },
  { prefix: ROUTES.khata, module: "khata" },
  { prefix: ROUTES.restaurant, module: "menu" },
  { prefix: ROUTES.categories, module: "menu" },
  { prefix: ROUTES.menuItems, module: "menu" },
  { prefix: ROUTES.themes, module: "menu" },
  { prefix: ROUTES.qr, module: "menu" },
  { prefix: ROUTES.translations, module: "menu" },
  { prefix: ROUTES.staff, module: "staff" },
];

/**
 * These came with table ordering or billing until they got a price of their
 * own. An account from before then has no word on them, and keeps them for as
 * long as what they need is on. reconcilePlan() then writes it down, and looks
 * up whether there is a second restaurant to keep.
 */
export const isNewerExtra = (key: ModuleKey): key is AddOnKey => key !== "menu" && key !== "orders" && key !== "billing" && key !== "staff";

export function normalizeModules(
  raw: Partial<OwnerModules> | null | undefined,
): OwnerModules {
  const base = { ...DEFAULT_MODULES };
  for (const key of MODULE_KEYS) {
    if (typeof raw?.[key] === "boolean") base[key] = raw[key] as boolean;
    else if (isNewerExtra(key)) base[key] = key !== "branches";
  }
  return base;
}

/** Which stored preset (if any) a set of flags matches, else "custom". */
export function detectPreset(modules: OwnerModules): ModulePreset {
  for (const name of ["core", "menu_only", "billing_only", "full"] as const) {
    const preset = MODULE_PRESETS[name];
    if (MODULE_KEYS.every((k) => preset[k] === modules[k])) return name;
  }
  return "custom";
}

export function resolveModules(input: {
  preset?: ModulePreset | null;
  modules?: Partial<OwnerModules> | null;
}): OwnerModules {
  if (input.preset && input.preset !== "custom") {
    return { ...MODULE_PRESETS[input.preset] };
  }
  return normalizeModules(input.modules);
}

/** Required module for a dashboard pathname, or null if always allowed. */
export function moduleForPath(pathname: string): ModuleKey | null {
  const match = ROUTE_MODULE.find(
    (entry) =>
      pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  return match ? match.module : null;
}

/** Where an owner lands: Billing when that's all they have, else the dashboard. */
export function moduleHome(modules: OwnerModules): string {
  if (!modules.menu && !modules.orders && modules.billing) {
    return ROUTES.billing;
  }
  return ROUTES.dashboard;
}
