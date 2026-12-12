/**
 * Firestore collection names.
 * Keep centralized so future modules (orders, analytics, etc.) plug in cleanly.
 */
export const COLLECTIONS = {
  users: "users",
  restaurants: "restaurants",
  categories: "categories",
  menuItems: "menuItems",
  orders: "orders",
  /** Server-only idempotency keys for guest order placement. */
  orderIdempotency: "orderIdempotency",
  /** Server-only admin action trail (Admin SDK writes). */
  adminAuditLogs: "adminAuditLogs",
  /** Owner bills / invoices. */
  bills: "bills",
  /** Server-only per-restaurant bill number sequence (Admin SDK writes). */
  billCounters: "billCounters",
  /** Server-only bill action trail (finalize / paid / void). */
  billAuditLogs: "billAuditLogs",
  /** Server-only daily guest menu view counters, id `${restaurantId}_${YYYY-MM-DD}`. */
  menuStats: "menuStats",
  /** Staff accounts, id = the staff member's Firebase uid. Admin SDK writes. */
  staff: "staff",
  /** Server-only PIN hashes and lockout counters, same id as `staff`. */
  staffSecrets: "staffSecrets",
} as const;
