import { extraOf } from "@/lib/menu/areas";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { billSnapshotFrom } from "@/features/billing/lib/map-bill";
import { isHeld, startHeld } from "@/features/orders/lib/kitchen";
import { channelLabel } from "@/lib/channels/names";
import { priceLines } from "@/lib/orders/price-items";
import { offlineBillSchema, staffOrderSchema, type BillOrdersInput, type OfflineBillInput, type StaffOrderInput } from "@/lib/pos/schemas";
import type {
  Bill,
  BillPayment,
  BillDraftInput,
  MenuItemRecord,
  OrderLineItem,
  OrderStatus,
  OwnerOrderView,
  PaymentMode,
  Restaurant,
  ServiceCall,
} from "@/types";

/** One thing done on this device that the server doesn't know yet. */
export type Op = {
  /** Place in the queue, given by the browser's storage. */
  seq?: number;
  /** Who did it: sent only while the same person is signed in. */
  uid: string;
  restaurantId: string;
  at: string;
  tries?: number;
  /** Why the server refused it. Kept for a person to look at. */
  stuck?: string;
} & OpWork;

export type OpWork =
  | { kind: "order"; order: OwnerOrderView; input: Omit<StaffOrderInput, "restaurantId" | "offline"> }
  | { kind: "bill"; bill: Bill; orderIds: string[]; orderType: OwnerOrderView["orderType"]; device: number; number: number; fyKey: string; /** Every bill of a split, this one too. */ partIds?: string[] }
  | { kind: "pay"; billId: string; billLabel: string; total: number; mode: PaymentMode; payments?: BillPayment[] }
  | { kind: "move"; orderIds: string[]; toTableId: string; tableLabel: string }
  | { kind: "close"; orderIds: string[]; by: string; reason?: string }
  | { kind: "status"; orderId: string; to: OrderStatus; reason?: string }
  | { kind: "start"; orderId: string }
  | { kind: "call"; callId: string };

export type Floor = { orders: OwnerOrderView[]; bills: Bill[]; calls: ServiceCall[] };

const sameBill = (bill: Bill, id: string) => bill.id === id || bill.clientKey === id;

/** Paying or closing a dine-in tab means the food was served. */
function settled(order: OwnerOrderView, at: string, closedBy?: string): OwnerOrderView {
  const served = order.orderType === "dine_in" && (order.status === "confirmed" || order.status === "ready");
  return { ...order, closedAt: at, ...(closedBy ? { closedBy } : {}), ...(served ? { status: "completed" as const } : {}) };
}

/**
 * After a bill is paid its orders close, unless it was one of several: then
 * they stay open, on a bill that is still to be paid, until the last one is.
 */
export function ordersAfterPayment(orders: OwnerOrderView[], bills: Bill[], paid: { id: string; splitKey?: string }, at: string): OwnerOrderView[] {
  const group = paid.splitKey ? bills.filter((b) => b.splitKey === paid.splitKey) : [];
  const ids = [paid.id, ...group.map((b) => b.id)];
  const next = group.find((b) => b.id !== paid.id && b.status === "finalized");
  return orders.map((o) => (!o.closedAt && ids.includes(o.billId ?? "") ? (next ? { ...o, billId: next.id } : settled(o, at)) : o));
}

/**
 * The floor as this device knows it: the last answer from the server with the
 * waiting work on top. Safe to apply again to an answer that already has it.
 */
export function applyOps(floor: Floor, ops: Op[]): Floor {
  let { orders, bills, calls } = floor;
  const change = (match: (o: OwnerOrderView) => boolean, to: (o: OwnerOrderView) => OwnerOrderView) => {
    orders = orders.map((o) => (match(o) ? to(o) : o));
  };
  for (const op of ops) {
    switch (op.kind) {
      case "order":
        if (!orders.some((o) => o.id === op.order.id)) orders = [op.order, ...orders];
        break;
      case "bill": {
        // The server may know it under another id: its own answer never got here.
        const known = bills.find((b) => sameBill(b, op.bill.id));
        const bill = known ? { ...op.bill, id: known.id } : op.bill;
        if (!known) bills = [bill, ...bills];
        else if (bill.paidAt && known.status === "finalized") bills = bills.map((b) => (b === known ? bill : b));
        const own = new Set([bill.id, ...(op.partIds ?? [])]);
        if (bill.splitKey) for (const b of bills) if (b.splitKey === bill.splitKey) own.add(b.id);
        change(
          (o) => op.orderIds.includes(o.id) && !o.closedAt && (!o.billId || own.has(o.billId)),
          (o) => (bill.paidAt ? settled({ ...o, billId: bill.id }, bill.paidAt) : { ...o, billId: bill.id }),
        );
        break;
      }
      case "pay": {
        const target = bills.find((b) => sameBill(b, op.billId));
        if (target?.status === "finalized") {
          bills = bills.map((b) => (b === target ? { ...b, status: "paid", paidAt: op.at, paymentMode: op.mode, payments: op.payments } : b));
        }
        orders = ordersAfterPayment(orders, bills, target ?? { id: op.billId }, op.at);
        break;
      }
      case "move":
        change(
          (o) => op.orderIds.includes(o.id) && !o.billId && !o.closedAt,
          (o) => ({ ...o, tableId: op.toTableId, tableLabel: op.tableLabel }),
        );
        break;
      case "close":
        change((o) => op.orderIds.includes(o.id) && !o.billId && !o.closedAt, (o) => settled(o, op.at, op.by));
        break;
      case "status":
        change((o) => o.id === op.orderId && canStep(o.status, op.to), (o) => ({ ...o, status: op.to }));
        break;
      case "start":
        change((o) => o.id === op.orderId && isHeld(o), (o) => startHeld(o, op.at));
        break;
      case "call":
        calls = calls.filter((c) => c.id !== op.callId);
        break;
    }
  }
  return { orders, bills, calls };
}

/** The same work, whichever device it comes from. */
export function opId(op: Op): string {
  const about =
    op.kind === "order" ? op.order.id
    : op.kind === "bill" ? op.bill.id
    : op.kind === "pay" ? op.billId
    : op.kind === "status" || op.kind === "start" ? op.orderId
    : op.kind === "call" ? op.callId
    : op.orderIds.join();
  return `${op.kind}:${op.at}:${about}`;
}

/** Orders and bills this work is about. */
export function aboutIds(op: Op): string[] {
  switch (op.kind) {
    case "order":
      return [op.order.id];
    case "bill":
      return [op.bill.id, ...op.orderIds];
    case "pay":
      return [op.billId];
    case "status":
    case "start":
      return [op.orderId];
    case "call":
      return [];
    default:
      return op.orderIds;
  }
}

const TURN: Record<Op["kind"], number> = { order: 0, move: 1, status: 1, start: 1, call: 1, bill: 2, close: 2, pay: 3 };
/**
 * Work from several devices as one list. Their clocks differ by minutes, so
 * what depends on what decides first: no bill before the order it is for.
 */
export function mergeOps(own: Op[], others: Op[]): Op[] {
  if (!others.length) return own;
  const seen = new Set(own.map(opId));
  return [...own, ...others.filter((op) => !seen.has(opId(op)))].sort((a, b) => TURN[a.kind] - TURN[b.kind] || a.at.localeCompare(b.at));
}

/** Other devices' work that must reach the server before `op` makes sense there. */
export function neededFirst(op: Op, others: Op[]): Op[] {
  if (op.kind === "order") return [];
  const bill = op.kind === "pay" ? others.find((x) => x.kind === "bill" && x.bill.id === op.billId) : undefined;
  const ids = new Set([...aboutIds(op), ...(bill ? aboutIds(bill) : [])]);
  return [...others.filter((x) => x.kind === "order" && ids.has(x.order.id)), ...(bill ? [bill] : [])];
}

/** For someone who may not see bills: only that the table has one. */
export function withoutMoney(op: Op): Op {
  if (op.kind === "pay") return { ...op, total: 0, mode: "other", payments: undefined };
  if (op.kind !== "bill") return op;
  const { id, status, splitKey, splitIndex, splitCount, paidAt, restaurantId, ownerId, currency, createdAt, updatedAt, restaurantSnapshot, tableLabel } = op.bill;
  return {
    ...op,
    bill: {
      id, status, splitKey, splitIndex, splitCount, paidAt, restaurantId, ownerId, currency, createdAt, updatedAt, restaurantSnapshot, tableLabel,
      billNumber: 0, billLabel: "", createdByUid: "", lineItems: [],
      ...computeTotals([], { type: "amount", value: 0 }, 0, currency),
    },
  };
}

const RANK: Record<OrderStatus, number> = { pending: 0, confirmed: 1, ready: 2, completed: 3, declined: 4, cancelled: 4 };
/** Orders only move forward, so older news can't undo newer. */
export function canStep(from: OrderStatus, to: OrderStatus): boolean {
  return RANK[from] < RANK[to] && RANK[from] < 3;
}

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function shortCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join("");
}

const COUNTER = { takeaway: "Takeaway", delivery: "Delivery" } as const;

/** The order as the server would have written it, priced from the menu on this device. */
export function offlineOrder(
  restaurant: Restaurant,
  menu: MenuItemRecord[],
  input: Omit<StaffOrderInput, "restaurantId" | "offline">,
  takenBy: string,
  at: string,
): OwnerOrderView {
  const table = input.type === "dine_in" ? restaurant.tables.find((x) => x.id === input.tableId) : null;
  if (input.type === "dine_in" && !table) throw new Error("Choose a table that is in use.");
  const { app } = input;
  const priced = priceLines(new Map(menu.filter((d) => d.isAvailable).map((d) => [d.id, d])), input.items, extraOf(table));
  if (!priced.ok) throw new Error(priced.message);
  return {
    id: input.key,
    restaurantId: restaurant.id,
    shortCode: shortCode(),
    tableId: table?.id ?? input.type,
    tableLabel: app ? channelLabel(app.channel, app.ref) : input.type === "dine_in" ? table!.label : COUNTER[input.type],
    items: input.later ? priced.items.map((line) => ({ ...line, later: true })) : priced.items,
    currency: restaurant.currency,
    total: app?.total ?? priced.total,
    status: "confirmed",
    guestNote: input.note || undefined,
    source: "staff",
    orderType: input.type,
    customerName: input.customerName || undefined,
    customerPhone: input.customerPhone || undefined,
    ...(app ? { channel: app.channel, channelRef: app.ref } : {}),
    takenBy: takenBy || undefined,
    createdAt: at,
    updatedAt: at,
    statusHistory: [{ status: "confirmed", at }],
  };
}

const lineName = (item: OrderLineItem) => (item.detail ? `${item.name} (${item.detail})` : item.name);

/** The same dish from three rounds is one line, as in bill_orders() in the database. */
export function billLines(orders: OwnerOrderView[]): BillDraftInput["lineItems"] {
  const lines = new Map<string, BillDraftInput["lineItems"][number]>();
  for (const order of [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))) {
    for (const item of order.items) {
      const key = `${lineName(item)}\n${item.price}`;
      const line = lines.get(key);
      if (line) line.quantity += item.quantity;
      else lines.set(key, { name: lineName(item), quantity: item.quantity, unitPrice: item.price });
    }
  }
  return [...lines.values()];
}

/** Device series, e.g. D1-2627-0001: GST allows several series, each unique within 16 characters. */
export function deviceLabel(device: number, fyKey: string, number: number): string {
  return `D${device}-${fyKey}-${String(number).padStart(4, "0")}`;
}

export function offlineBill(
  restaurant: Restaurant,
  orders: OwnerOrderView[],
  input: Omit<BillOrdersInput, "restaurantId"> & { key: string },
  numbered: { device: number; number: number; fyKey: string },
  uid: string,
  at: string,
  /** One of several bills for these orders. */
  part?: { lines: BillDraftInput["lineItems"]; splitKey: string; index: number; count: number },
): Bill {
  const lineItems = normalizeLineItems(part?.lines ?? billLines(orders));
  const first = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  return {
    id: input.key,
    restaurantId: restaurant.id,
    ownerId: restaurant.ownerId,
    billNumber: numbered.number,
    billLabel: deviceLabel(numbered.device, numbered.fyKey, numbered.number),
    status: input.paymentMode ? "paid" : "finalized",
    customerName: input.customerName || first?.customerName,
    customerPhone: input.customerPhone || first?.customerPhone,
    lineItems,
    // Only a GST-registered place may charge GST: no GSTIN, no tax.
    ...computeTotals(lineItems, input.discount, restaurant.gstin ? (restaurant.taxRate ?? 0) : 0, restaurant.currency),
    ...(input.discount.reason ? { discountReason: input.discount.reason } : {}),
    tableLabel: first?.tableLabel,
    currency: restaurant.currency,
    restaurantSnapshot: billSnapshotFrom(restaurant),
    createdByUid: uid,
    createdAt: at,
    updatedAt: at,
    finalizedAt: at,
    ...(input.paymentMode ? { paidAt: at, paymentMode: input.paymentMode } : {}),
    ...(part ? { splitKey: part.splitKey, splitIndex: part.index, splitCount: part.count } : {}),
  };
}

/** What the server gets for a bill made here. */
export function billPayload(op: Extract<Op, { kind: "bill" }>): OfflineBillInput {
  const { bill } = op;
  return {
    restaurantId: op.restaurantId,
    key: bill.id,
    device: op.device,
    number: op.number,
    fyKey: op.fyKey,
    orderIds: op.orderIds,
    lines: bill.lineItems.map(({ id, name, quantity, unitPrice }) => ({ id, name, quantity, unitPrice })),
    discount: { type: bill.discount.type, value: bill.discount.value, reason: bill.discountReason },
    taxRate: bill.tax.rate,
    total: bill.total,
    customerName: bill.customerName,
    customerPhone: bill.customerPhone,
    tableLabel: bill.tableLabel,
    orderType: op.orderType,
    madeAt: bill.finalizedAt ?? op.at,
    paidAt: bill.paidAt,
    // Khata needs the internet, so a bill made here never has it.
    paymentMode: bill.paymentMode === "credit" ? undefined : bill.paymentMode,
    ...(bill.splitKey ? { split: { key: bill.splitKey, index: bill.splitIndex!, count: bill.splitCount! } } : {}),
  };
}

/** What the server gets for an order taken here. */
export function orderPayload(op: Extract<Op, { kind: "order" }>): StaffOrderInput {
  const { order } = op;
  return {
    ...op.input,
    restaurantId: op.restaurantId,
    // Another device may send it: the sale still belongs to who took it.
    offline: { at: op.at, shortCode: order.shortCode, tableLabel: order.tableLabel, lines: order.items, takenBy: order.takenBy ?? "" },
  };
}

/** Checked while the person is still there, so a typing mistake can't get stuck in the queue later. */
export function assertSendable(op: Op): void {
  const result =
    op.kind === "order"
      ? staffOrderSchema.safeParse(orderPayload(op))
      : op.kind === "bill"
        ? offlineBillSchema.safeParse(billPayload(op))
        : null;
  if (result?.error) throw new Error(result.error.issues[0]?.message ?? "This couldn’t be saved.");
}
