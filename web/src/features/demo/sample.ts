import { channelLabel } from "@/lib/channels/names";
import demoMenu from "@/data/demo-menu.json";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { addDays, istBounds, istDay } from "@/features/reports/lib/days";
import type {
  Bill,
  BillDraftInput,
  Category,
  DemoMenuJson,
  MenuItemRecord,
  OrderLineItem,
  OrderStatus,
  OwnerOrderView,
  PaymentMode,
  Restaurant,
} from "@/types";

/** A made-up restaurant for the sample dashboard. Nothing here is stored. */
const menu = demoMenu as DemoMenuJson;
const EPOCH = "2026-01-01T00:00:00.000Z";

export const sampleRestaurant: Restaurant = {
  id: "demo",
  ownerId: "demo",
  name: menu.restaurant,
  slug: "demo",
  address: menu.address,
  // Sample number: the state code 00 doesn't exist.
  gstin: "00AAAAA0000A1Z5",
  fssai: "00000000000000",
  taxRate: 5,
  currency: menu.currency ?? "₹",
  theme: "dark",
  menuView: "full",
  autoThemes: "all",
  mutedOccasions: [],
  status: "published",
  approvalStatus: "approved",
  orderGeoRadiusMeters: 120,
  requireGuestGps: false,
  orderingEnabled: true,
  tables: Array.from({ length: 12 }, (_, i) => ({ id: `t${i + 1}`, label: `Table ${i + 1}`, isActive: true, ...(i > 8 ? { area: "Rooftop", extra: 10 } : {}) })),
  createdAt: EPOCH,
  updatedAt: EPOCH,
};

export const sampleCategories: Category[] = menu.categories.map((category, i) => ({
  id: `cat${i}`,
  restaurantId: "demo",
  name: category.name,
  sortOrder: i,
  isVisible: true,
  createdAt: EPOCH,
  updatedAt: EPOCH,
}));

export const sampleItems: MenuItemRecord[] = menu.categories.flatMap((category, c) =>
  category.items.map((item, i) => ({
    id: item.id,
    restaurantId: "demo",
    categoryId: `cat${c}`,
    name: item.name,
    description: item.description,
    price: item.price,
    tags: item.tags ?? [],
    variants: item.variants ?? [],
    addons: item.addons ?? [],
    isAvailable: true,
    sortOrder: i,
    createdAt: EPOCH,
    updatedAt: EPOCH,
  })),
);

let codes = 104;

export function sampleOrder(
  lines: OrderLineItem[],
  more: Partial<OwnerOrderView> & { minutesAgo?: number },
): OwnerOrderView {
  const { minutesAgo = 0, ...rest } = more;
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  codes += 1;
  return {
    id: `demo-${codes}`,
    restaurantId: "demo",
    shortCode: `A-${codes}`,
    tableId: "",
    tableLabel: "",
    items: lines,
    currency: sampleRestaurant.currency,
    total: lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
    status: "confirmed",
    source: "staff",
    orderType: "dine_in",
    createdAt: at,
    updatedAt: at,
    statusHistory: [],
    ...rest,
  };
}

const pick = (index: number, quantity = 1): OrderLineItem => {
  const item = sampleItems[index % sampleItems.length];
  return { id: item.id, name: item.name, price: item.variants[0]?.price ?? item.price, quantity };
};

export function sampleOrders(): OwnerOrderView[] {
  const at = (table: number, minutesAgo: number, status: OrderStatus, lines: OrderLineItem[], more: Partial<OwnerOrderView> = {}) =>
    sampleOrder(lines, { tableId: `t${table}`, tableLabel: `Table ${table}`, minutesAgo, status, ...more });
  return [
    at(2, 48, "completed", [pick(0, 2), pick(4)], { takenBy: "Ravi" }),
    at(2, 12, "confirmed", [pick(9)], { source: "guest" }),
    at(4, 2, "pending", [pick(6, 2), pick(1)], { source: "guest", guestNote: "Less spicy please" }),
    at(7, 21, "ready", [pick(8), pick(2, 2)], { takenBy: "Ravi" }),
    sampleOrder([pick(3, 2)], { orderType: "takeaway", customerName: "Priya", minutesAgo: 9, takenBy: "Counter" }),
    sampleOrder([pick(5), pick(9)], {
      orderType: "delivery", channel: "zomato", channelRef: "6120044251", tableLabel: channelLabel("zomato", "6120044251"), minutesAgo: 6, takenBy: "Counter",
    }),
  ];
}

export function sampleBill(
  number: number,
  lines: BillDraftInput["lineItems"],
  discount: BillDraftInput["discount"],
  more: Partial<Bill> & { at: string },
  restaurant: Restaurant = sampleRestaurant,
): Bill {
  const { at, ...rest } = more;
  const lineItems = normalizeLineItems(lines);
  return {
    id: `demo-bill-${number}`,
    restaurantId: restaurant.id,
    ownerId: restaurant.ownerId,
    billNumber: number,
    billLabel: `INV-${String(number).padStart(4, "0")}`,
    status: "finalized",
    lineItems,
    ...computeTotals(lineItems, discount, restaurant.gstin ? (restaurant.taxRate ?? 0) : 0, restaurant.currency),
    currency: restaurant.currency,
    restaurantSnapshot: {
      name: restaurant.name,
      address: restaurant.address,
      gstin: restaurant.gstin,
      fssai: restaurant.fssai,
    },
    createdByUid: "demo",
    createdAt: at,
    updatedAt: at,
    finalizedAt: at,
    ...rest,
  };
}

/** Yesterday, and today up to now: steady numbers, no dice. */
export function sampleBills(): Bill[] {
  const today = istDay(new Date());
  const modes: PaymentMode[] = ["upi", "cash", "upi", "card", "upi", "cash"];
  const bills: Bill[] = [];
  for (const [day, count] of [[addDays(today, -1), 26], [today, 22]] as const) {
    const open = Date.parse(istBounds(day, day).start) + 9 * 3_600_000;
    for (let i = 0; i < count; i++) {
      const at = new Date(open + i * 31 * 60_000);
      if (at.getTime() > Date.now()) break;
      const n = bills.length + 1;
      const lines = [pick(i * 5 + 1, 1 + (i % 3)), pick(i * 3 + 2), pick(i % 4, 2)].map((l) => ({
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.price,
      }));
      const iso = at.toISOString();
      bills.push(
        sampleBill(n, lines, { type: "percent", value: i % 9 === 4 ? 10 : 0 }, {
          at: iso,
          status: i === 11 ? "void" : "paid",
          ...(i === 11 ? { voidedAt: iso } : { paidAt: iso, paymentMode: modes[i % modes.length] }),
          tableLabel: `Table ${(i % 12) + 1}`,
        }),
      );
    }
  }
  return bills;
}
