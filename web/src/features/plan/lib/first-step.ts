import { ROUTES } from "@/constants/routes";
import type { AddOnKey } from "@/types";

/** Where each extra starts being useful. */
export const FIRST_STEP: Record<AddOnKey, { href: string; label: string }> = {
  orders: { href: ROUTES.tables, label: "Open your tables" },
  billing: { href: ROUTES.billingNew, label: "Make your first bill" },
  staff: { href: ROUTES.staff, label: "Add your staff" },
  khata: { href: ROUTES.khata, label: "Open your khata" },
  customers: { href: ROUTES.customers, label: "Set up your stamp card" },
  stock: { href: ROUTES.stock, label: "Count your stock" },
  reports: { href: ROUTES.reports, label: "See your reports" },
  branches: { href: `${ROUTES.settings}#branches`, label: "Add your second restaurant" },
  recipes: { href: ROUTES.stock, label: "Add your first recipe" },
  kitchen: { href: ROUTES.orders, label: "Set up your stations" },
  bookings: { href: ROUTES.tables, label: "Add a booking" },
  online: { href: `${ROUTES.settings}#online-payments`, label: "Connect your Razorpay" },
};
