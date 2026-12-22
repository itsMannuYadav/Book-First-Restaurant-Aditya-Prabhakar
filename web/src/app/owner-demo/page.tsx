"use client";

import { useMemo } from "react";
import Link from "next/link";
import { QRCodeCanvas } from "qrcode.react";
import {
  Armchair,
  ArrowUpRight,
  ChartColumn,
  ClipboardList,
  Layers3,
  Lock,
  QrCode,
  Receipt,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import demoMenu from "@/data/demo-menu.json";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { useDemo } from "@/features/demo/demo-provider";
import { money } from "@/features/pos/lib/pos";
import { istDay } from "@/features/reports/lib/days";
import { buildReport } from "@/features/reports/lib/report";
import { cn } from "@/lib/utils";
import type { DemoMenuJson } from "@/types";

const menu = demoMenu as DemoMenuJson;
const DEMO_SLUG = DEMO_MENU_SLUG;

const itemCount = menu.categories.reduce(
  (sum, category) => sum + category.items.length,
  0,
);

const actions = [
  {
    title: "Tables",
    body: "Take an order, bill a table, move it. Try it here.",
    icon: Armchair,
    href: ROUTES.ownerDemoTables,
  },
  {
    title: "Reports",
    body: "Sales, payment modes and top dishes. Try it here.",
    icon: ChartColumn,
    href: ROUTES.ownerDemoReports,
  },
  {
    title: "Orders",
    body: "Confirm, decline, and complete dine-in tickets.",
    icon: ClipboardList,
    href: ROUTES.signup,
  },
  {
    title: "Billing",
    body: "Raise and send customer invoices instantly.",
    icon: Receipt,
    href: ROUTES.signup,
  },
  {
    title: "Restaurant",
    body: "Name, hours, address, pin, and tables.",
    icon: Store,
    href: ROUTES.signup,
  },
  {
    title: "Categories",
    body: "Sections guests scroll through.",
    icon: Layers3,
    href: ROUTES.signup,
  },
  {
    title: "Menu Items",
    body: "Dishes, prices, tags, and badges.",
    icon: UtensilsCrossed,
    href: ROUTES.signup,
  },
  {
    title: "QR Code",
    body: "Share the link guests scan.",
    icon: QrCode,
    href: ROUTES.signup,
  },
] as const;

type DemoOrderStatus = "pending" | "confirmed" | "ready" | "completed";

const DEMO_ORDERS: Array<{
  id: string;
  shortCode: string;
  tableLabel: string;
  status: DemoOrderStatus;
  total: number;
  items: string;
}> = [
  {
    id: "1",
    shortCode: "A-104",
    tableLabel: "Table 4",
    status: "pending",
    total: 620,
    items: "Cappuccino, Truffle Mushroom Crostini",
  },
  {
    id: "2",
    shortCode: "A-103",
    tableLabel: "Table 7",
    status: "confirmed",
    total: 1180,
    items: "Pan-Seared Salmon Fillet, Matcha Ceremonial Cloud",
  },
  {
    id: "3",
    shortCode: "A-102",
    tableLabel: "Table 2",
    status: "ready",
    total: 340,
    items: "Pistachio & Raspberry Tart",
  },
  {
    id: "4",
    shortCode: "A-101",
    tableLabel: "Table 1",
    status: "completed",
    total: 890,
    items: "Herb-Crusted Rack of Lamb, Gold Leaf Caramel Latte",
  },
];

function statusStyle(status: DemoOrderStatus): string {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-900";
    case "confirmed":
      return "bg-blue-100 text-blue-900";
    case "ready":
      return "bg-emerald-100 text-emerald-900";
    case "completed":
      return "bg-foreground/5 text-foreground";
  }
}

function statusLabel(status: DemoOrderStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "confirmed":
      return "Confirmed";
    case "ready":
      return "Ready";
    case "completed":
      return "Completed";
  }
}

export default function OwnerDemoPage() {
  const { bills, orders, restaurant } = useDemo();
  const today = istDay(new Date());
  const report = buildReport(bills.filter((b) => istDay(b.createdAt) === today), []);
  const stats = [
    { label: "Sales today", value: money(restaurant.currency, report.sales) },
    { label: "Bills today", value: String(report.bills) },
    { label: "Tables in use", value: String(new Set(orders.filter((o) => o.tableId && !o.closedAt).map((o) => o.tableId)).size) },
    { label: "Dishes on the menu", value: String(itemCount) },
  ];
  const menuUrl = useMemo(() => {
    if (typeof window === "undefined") return ROUTES.publicMenu(DEMO_SLUG);
    return `${window.location.origin}${ROUTES.publicMenu(DEMO_SLUG)}`;
  }, []);

  return (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground">{menu.restaurant}</h1>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-semibold text-emerald-900">
              <span className="size-2 rounded-full bg-emerald-600" aria-hidden />
              Live
            </span>
            <Link href={ROUTES.publicMenu(DEMO_SLUG)} target="_blank" className={buttonVariants()}>
              Open menu
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-border bg-card p-5 shadow-sm"
            >
              <p className="text-sm text-muted-foreground">
                {stat.label}
              </p>
              <p className="mt-1.5 font-heading text-2xl font-bold text-foreground">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.title}
                href={action.href}
                className="relative rounded-2xl border border-border bg-card p-4 transition-colors outline-none hover:border-brand/50 hover:bg-brand-tint/50 focus-visible:ring-3 focus-visible:ring-ring/30 sm:p-5"
              >
                {action.href === ROUTES.signup ? <Lock className="absolute top-5 right-5 size-3.5 text-muted-foreground/60" aria-hidden /> : null}
                <Icon className="size-5 text-primary" aria-hidden />
                <h2 className="mt-3 font-semibold text-foreground">{action.title}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{action.body}</p>
              </Link>
            );
          })}
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <h2 className="font-heading text-2xl font-bold text-foreground">
              Recent orders
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Sample tickets — sign up to confirm, decline, and track real
              orders.
            </p>

            <ul className="mt-4 space-y-3">
              {DEMO_ORDERS.map((order) => (
                <li
                  key={order.id}
                  className="rounded-2xl border border-border bg-card p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-heading text-xl font-bold tracking-tight text-foreground">
                        {order.shortCode}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {order.tableLabel}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                          statusStyle(order.status),
                        )}
                      >
                        {statusLabel(order.status)}
                      </span>
                      <p className="mt-2 text-sm font-semibold text-foreground">
                        ₹{order.total.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 border-t border-dashed border-border pt-3 text-sm text-muted-foreground">
                    {order.items}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="font-heading text-2xl font-bold text-foreground">
              QR Code
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Scan it — this one really opens the sample menu.
            </p>
            <div className="mt-4 inline-flex rounded-[1.75rem] border border-border bg-white p-6 shadow-[0_20px_50px_rgba(20,17,14,0.08)]">
              <QRCodeCanvas value={menuUrl} size={180} level="M" includeMargin />
            </div>
            <p className="mt-3 max-w-xs text-xs break-all text-muted-foreground">
              {ROUTES.publicMenu(DEMO_SLUG)}
            </p>
          </div>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-border bg-foreground px-6 py-8 text-center text-primary-foreground sm:px-10">
          <p className="font-heading text-2xl font-bold">
            Ready to run your own restaurant like this?
          </p>
          <p className="mt-2 text-white/70">
            Create your workspace, publish your menu, manage orders, and send
            customer invoices — all in one place.
          </p>
          <Link
            href={ROUTES.signup}
            className={cn(
              buttonVariants({ size: "lg" }),
              "mt-5 gap-2 bg-brand text-foreground hover:bg-brand/85",
            )}
          >
            Get started free
          </Link>
        </div>
      </div>
  );
}
