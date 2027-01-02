import type { ModuleKey } from "@/types";

/** Slug of the built-in sample menu used in marketing and demos. */
export const DEMO_MENU_SLUG = "cafe-aroma";

export const ROUTES = {
  home: "/",
  login: "/login",
  signup: "/signup",
  dashboard: "/dashboard",
  tables: "/tables",
  practice: "/tables/practice",
  reports: "/reports",
  orders: "/orders",
  stock: "/stock",
  customers: "/customers",
  cash: "/cash",
  khata: "/khata",
  restaurant: "/restaurant",
  categories: "/categories",
  menuItems: "/menu-items",
  themes: "/themes",
  qr: "/qr",
  translations: "/translations",
  settings: "/settings",
  plan: "/plan",
  staff: "/staff",
  staffLogin: "/staff-login",
  orderKot: (id: string) => `/orders/${id}/print`,
  billing: "/billing",
  billingNew: "/billing/new",
  bill: (id: string) => `/billing/${id}`,
  billPrint: (id: string) => `/billing/${id}/print`,
  reportPrint: "/reports/print",
  publicMenu: (slug: string) => `/m/${slug}`,
  /** Table QR: preselects the guest's table when ordering. */
  publicMenuForTable: (slug: string, tableId: string) =>
    `/m/${slug}?table=${encodeURIComponent(tableId)}`,
  ownerDemo: "/owner-demo",
  ownerDemoTables: "/owner-demo/tables",
  ownerDemoReports: "/owner-demo/reports",
  ownerDemoOrders: "/owner-demo/orders",
  ownerDemoBilling: "/owner-demo/billing",
  ownerDemoMenu: "/owner-demo/menu",
  guides: "/guides",
  guideQrMenu: "/guides/qr-code-menu-for-restaurant",
  guideQrMenuHindi: "/hi/menu-card-ka-qr-code-kaise-banaye",
  guideKot: "/guides/kot-in-restaurant",
  toolMenuHindi: "/hi/restaurant-menu-list-hindi",
  toolGst: "/tools/restaurant-gst-calculator",
  photoCredits: "/photo-credits",
  about: "/about",
  contact: "/contact",
  pricing: "/pricing",
  terms: "/terms",
  privacy: "/privacy",
  refunds: "/refunds",
  shipping: "/shipping",
  admin: "/admin",
  adminApprovals: "/admin/approvals",
  adminOwners: "/admin/owners",
  adminOwner: (uid: string) => `/admin/owners/${uid}`,
  adminRestaurants: "/admin/restaurants",
  adminRestaurant: (id: string) => `/admin/restaurants/${id}`,
  adminRestaurantMenu: (id: string) => `/admin/restaurants/${id}/menu`,
  adminPhotos: "/admin/photos",
  adminLooks: "/admin/looks",
  adminAi: "/admin/ai",
  adminLogs: "/admin/logs",
} as const;

/** `module` gates visibility + access; undefined = always shown. */
export const DASHBOARD_NAV: ReadonlyArray<{
  href: string;
  label: string;
  module?: ModuleKey;
}> = [
  { href: ROUTES.dashboard, label: "Dashboard" },
  { href: ROUTES.orders, label: "Orders", module: "orders" },
  { href: ROUTES.billing, label: "Billing", module: "billing" },
  { href: ROUTES.restaurant, label: "Restaurant", module: "menu" },
  { href: ROUTES.categories, label: "Categories", module: "menu" },
  { href: ROUTES.menuItems, label: "Menu Items", module: "menu" },
  { href: ROUTES.themes, label: "Themes", module: "menu" },
  { href: ROUTES.translations, label: "Languages", module: "menu" },
  { href: ROUTES.qr, label: "QR Code", module: "menu" },
  { href: ROUTES.settings, label: "Settings" },
];

export const ADMIN_NAV = [
  { href: ROUTES.admin, label: "Overview" },
  { href: ROUTES.adminApprovals, label: "Approvals" },
  { href: ROUTES.adminRestaurants, label: "Restaurants" },
  { href: ROUTES.adminOwners, label: "Owners" },
  { href: ROUTES.adminPhotos, label: "Dish photos" },
  { href: ROUTES.adminLooks, label: "Festival looks" },
  { href: ROUTES.adminAi, label: "AI usage" },
  { href: ROUTES.adminLogs, label: "Logs" },
] as const;
