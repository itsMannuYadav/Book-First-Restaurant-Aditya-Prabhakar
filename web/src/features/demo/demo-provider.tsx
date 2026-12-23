"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  sampleBill,
  sampleBills,
  sampleCategories,
  sampleItems,
  sampleOrder,
  sampleOrders,
  sampleRestaurant,
} from "@/features/demo/sample";
import { paidWith } from "@/features/billing/lib/payments";
import { channelLabel } from "@/lib/channels/names";
import { ordersAfterPayment } from "@/features/pos/lib/outbox";
import { round2 } from "@/features/billing/lib/bill-calcs";
import { startHeld } from "@/features/orders/lib/kitchen";
import type { Pos } from "@/features/pos/lib/pos";
import { describeChoices, unitPrice } from "@/lib/menu/choices";
import type { Bill, OwnerOrderView, ServiceCall } from "@/types";

const DemoContext = createContext<Pos | null>(null);

/** The sample restaurant, alive in this tab only: refresh and it starts over. */
export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = useState<OwnerOrderView[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [calls, setCalls] = useState<ServiceCall[]>([]);

  const patch = (ids: string[], change: Partial<OwnerOrderView>) =>
    setOrders((list) => list.map((o) => (ids.includes(o.id) ? { ...o, ...change } : o)));

  // Times are "minutes ago", so the sample is made in the browser, not on the server.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- see above; runs once */
    setOrders(sampleOrders());
    setBills(sampleBills());
    setCalls([
      { id: "call-1", tableId: "t7", tableLabel: "Table 7", kind: "water", createdAt: new Date(Date.now() - 60_000).toISOString() },
    ]);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const pos: Pos = {
    restaurant: sampleRestaurant,
    categories: sampleCategories,
    items: sampleItems,
    orders,
    bills,
    calls,
    hasBilling: true,
    billsTables: true,
    placeOrder: async (input) => {
      const lines = input.items.flatMap((line) => {
        const item = sampleItems.find((x) => x.id === line.id);
        if (!item) return [];
        const variant = item.variants.find((v) => v.id === line.variantId);
        const addons = item.addons.filter((a) => line.addonIds?.includes(a.id));
        return [
          { id: item.id, name: item.name, price: unitPrice(item, variant, addons), quantity: line.quantity, detail: describeChoices(variant, addons), ...(input.later ? { later: true as const } : {}) },
        ];
      });
      const table = sampleRestaurant.tables.find((x) => x.id === input.tableId);
      const order = sampleOrder(lines, {
        tableId: table?.id ?? "",
        tableLabel: input.app ? channelLabel(input.app.channel, input.app.ref) : (table?.label ?? ""),
        ...(input.app ? { channel: input.app.channel, channelRef: input.app.ref, ...(input.app.total ? { total: input.app.total } : {}) } : {}),
        orderType: input.type,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        guestNote: input.note,
        takenBy: "You",
      });
      setOrders((list) => [order, ...list]);
      return order;
    },
    billOrders: async ({ orderIds, discount, customerPhone, paymentMode }) => {
      const picked = orders.filter((o) => orderIds.includes(o.id));
      const lines = new Map<string, { name: string; quantity: number; unitPrice: number }>();
      for (const item of picked.flatMap((o) => o.items)) {
        const name = item.detail ? `${item.name} (${item.detail})` : item.name;
        const key = `${name}|${item.price}`;
        const line = lines.get(key);
        lines.set(key, { name, unitPrice: item.price, quantity: round2((line?.quantity ?? 0) + item.quantity) });
      }
      const at = new Date().toISOString();
      const bill = sampleBill(bills.length + 1, [...lines.values()], discount, {
        at,
        customerPhone,
        tableLabel: picked[0]?.tableLabel || "Takeaway",
        ...(paymentMode ? { status: "paid" as const, paidAt: at, paymentMode } : {}),
      });
      setBills((list) => [...list, bill]);
      patch(orderIds, { billId: bill.id, ...(paymentMode ? { closedAt: at } : {}) });
      return bill;
    },
    splitBills: async ({ orderIds, customerPhone, key, parts }) => {
      const tableLabel = orders.find((o) => orderIds.includes(o.id))?.tableLabel || "Takeaway";
      const at = new Date().toISOString();
      const made = parts.map((part, i) =>
        sampleBill(bills.length + 1 + i, part.lines, part.discount, {
          at, customerPhone, tableLabel, splitKey: key, splitIndex: i + 1, splitCount: parts.length,
        }),
      );
      setBills((list) => [...list, ...made]);
      patch(orderIds, { billId: made[0].id });
      return made;
    },
    payBill: async (bill, payments) => {
      const at = new Date().toISOString();
      const paid: Bill = { ...bill, status: "paid", paidAt: at, ...paidWith(payments) };
      const next = [...bills.filter((b) => b.id !== bill.id), paid];
      setBills(next);
      setOrders((list) => ordersAfterPayment(list, next, paid, at));
      return paid;
    },
    moveTab: async (orderIds, toTableId) =>
      patch(orderIds, { tableId: toTableId, tableLabel: sampleRestaurant.tables.find((x) => x.id === toTableId)?.label }),
    closeTab: async (orderIds) =>
      patch(orderIds, { status: "completed", closedAt: new Date().toISOString(), closedBy: "You" }),
    setOrderStatus: async (order, status) => patch([order.id], { status }),
    startOrder: async (order) => patch([order.id], startHeld(order, new Date().toISOString())),
    finishCall: async (id) => setCalls((list) => list.filter((call) => call.id !== id)),
  };

  return <DemoContext value={pos}>{children}</DemoContext>;
}

export function useDemo(): Pos {
  const pos = useContext(DemoContext);
  if (!pos) throw new Error("useDemo needs DemoProvider");
  return pos;
}
