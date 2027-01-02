import { MODULE_KEYS } from "@/constants/modules";
import { needsOf } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import type { ModuleKey, OwnerModules } from "@/types";

export type StaffRole = "manager" | "cashier" | "waiter";

export const STAFF_ROLE_KEYS: StaffRole[] = ["manager", "cashier", "waiter"];

export const MAX_STAFF = 15;

/** PINs are 4–6 digits: easy on a busy floor, locked after repeated misses. */
export const STAFF_PIN_PATTERN = /^\d{4,6}$/;
export const STAFF_MAX_PIN_ATTEMPTS = 5;
export const STAFF_LOCK_MINUTES = 15;

export const STAFF_ROLES: Record<
  StaffRole,
  { label: string; description: string; modules: ModuleKey[]; routes: string[] }
> = {
  manager: {
    label: "Manager",
    description: "Orders, bills and the menu — mark dishes sold out, change prices.",
    modules: ["menu", "orders", "billing"],
    routes: [
      ROUTES.tables,
      ROUTES.orders,
      ROUTES.billing,
      ROUTES.reports,
      ROUTES.stock,
      ROUTES.customers,
      ROUTES.cash,
      ROUTES.khata,
      ROUTES.menuItems,
      ROUTES.categories,
      ROUTES.translations,
      ROUTES.qr,
    ],
  },
  cashier: {
    label: "Cashier",
    description: "Tables, orders and bills — collect payment and print invoices.",
    modules: ["orders", "billing"],
    routes: [ROUTES.tables, ROUTES.orders, ROUTES.billing, ROUTES.cash, ROUTES.khata],
  },
  waiter: {
    label: "Waiter / Kitchen",
    description: "Take orders at the table, confirm tickets and print KOTs. No bills.",
    modules: ["orders"],
    routes: [ROUTES.tables, ROUTES.orders],
  },
};

export function isStaffRole(value: unknown): value is StaffRole {
  return value === "manager" || value === "cashier" || value === "waiter";
}

/**
 * What a staff member may use: their role's modules, limited to what the
 * owner has. Nothing at all while the owner's Staff add-on is off.
 */
export function staffModules(role: StaffRole, owner: OwnerModules): OwnerModules {
  const allowed = new Set<ModuleKey>(owner.staff ? STAFF_ROLES[role].modules : []);
  const may = (key: ModuleKey): boolean => {
    if (key === "staff" || key === "branches") return false;
    // An extra goes with what it needs: whoever takes bills also sees the khata.
    const root = key === "menu" ? key : (needsOf(key)[0] ?? key);
    return allowed.has(root) && owner[key];
  };
  return Object.fromEntries(MODULE_KEYS.map((key) => [key, may(key)])) as OwnerModules;
}

/** Dashboard pages a staff member may open. */
export function staffCanAccess(
  role: StaffRole,
  modules: OwnerModules,
  pathname: string,
): boolean {
  return STAFF_ROLES[role].routes.some((route) => {
    const under = pathname === route || pathname.startsWith(`${route}/`);
    if (!under) return false;
    if (route === ROUTES.orders || route === ROUTES.tables) return modules.orders;
    // The database asks for both: recipes belong to the menu.
    if (route === ROUTES.stock) return modules.stock && modules.menu;
    if (route === ROUTES.customers) return modules.customers && modules.menu;
    if (route === ROUTES.cash || route === ROUTES.khata) return modules.khata;
    if (route === ROUTES.billing || route === ROUTES.reports) return modules.billing;
    return modules.menu;
  });
}

export function staffHome(role: StaffRole, modules: OwnerModules): string {
  return (
    STAFF_ROLES[role].routes.find((route) => staffCanAccess(role, modules, route)) ??
    ROUTES.staffLogin
  );
}
