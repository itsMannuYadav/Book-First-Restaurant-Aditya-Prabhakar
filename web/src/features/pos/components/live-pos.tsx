"use client";

import { useEffect, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { PosScreen } from "@/features/pos/components/pos-screen";
import type { Pos } from "@/features/pos/lib/pos";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { ownerFetch } from "@/lib/owner/api-client";
import { billsTables, subscribeOpenBills } from "@/lib/supabase/bills";
import { listCategories } from "@/lib/supabase/categories";
import { getErrorMessage } from "@/lib/supabase/errors";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { subscribeOwnerOrders, updateOrderStatus } from "@/lib/supabase/orders";
import { addRestaurantTables } from "@/lib/supabase/restaurants";
import { finishServiceCall, subscribeServiceCalls } from "@/lib/supabase/service-calls";
import { t } from "@/lib/i18n/owner";
import type { Bill, Category, MenuItemRecord, OwnerOrderView, ServiceCall } from "@/types";

const post = <T,>(path: string, body: unknown) => ownerFetch<T>(path, { method: "POST", body: JSON.stringify(body) });

export function LivePos() {
  const { restaurant, loading, refresh } = useOwnerRestaurant();
  const { hasModule, staff } = useAuth();
  const hasBilling = hasModule("billing");
  const restaurantId = restaurant?.id;
  const [menu, setMenu] = useState<{ items: MenuItemRecord[]; categories: Category[] } | null>(null);
  const [orders, setOrders] = useState<OwnerOrderView[] | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [calls, setCalls] = useState<ServiceCall[]>([]);
  const [staffBills, setStaffBills] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    Promise.all([listMenuItems(restaurantId), listCategories(restaurantId)])
      .then(([items, categories]) => !cancelled && setMenu({ items, categories }))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    if (!hasBilling) void billsTables(restaurantId).then((yes) => !cancelled && setStaffBills(yes));
    const stops = [
      subscribeOwnerOrders(
        restaurantId,
        (next) => {
          setOrders(next);
          setError(null);
        },
        setError,
      ),
      subscribeServiceCalls(restaurantId, setCalls),
      ...(hasBilling ? [subscribeOpenBills(restaurantId, setBills)] : []),
    ];
    return () => {
      cancelled = true;
      for (const stop of stops) stop();
    };
  }, [restaurantId, hasBilling]);

  const pos = useMemo<Pos | null>(() => {
    if (!restaurant || !menu || !orders) return null;
    // Shown at once; the live subscription brings everyone else up to date.
    const patch = (ids: string[], change: Partial<OwnerOrderView>) =>
      setOrders((list) => list?.map((o) => (ids.includes(o.id) ? { ...o, ...change } : o)) ?? null);
    const keepBill = (bill: Bill) => setBills((list) => [bill, ...list.filter((b) => b.id !== bill.id)]);
    const body = (input: object) => ({ ...input, restaurantId: restaurant.id });
    return {
      restaurant,
      ...menu,
      orders,
      bills,
      calls,
      hasBilling,
      billsTables: hasBilling || staffBills,
      placeOrder: async (input) => {
        const { order } = await post<{ order: OwnerOrderView }>("/api/pos/orders", body(input));
        setOrders((list) => [order, ...(list ?? []).filter((o) => o.id !== order.id)]);
        return order;
      },
      billOrders: async (input) => {
        const { bill } = await post<{ bill: Bill }>("/api/pos/bill", body(input));
        keepBill(bill);
        patch(input.orderIds, { billId: bill.id, ...(bill.paidAt ? { closedAt: bill.paidAt } : {}) });
        return bill;
      },
      payBill: async (bill, paymentMode) => {
        const { bill: paid } = await post<{ bill: Bill }>(`/api/billing/bills/${bill.id}/status`, { status: "paid", paymentMode });
        keepBill(paid);
        setOrders((list) => list?.map((o) => (o.billId === bill.id ? { ...o, closedAt: paid.paidAt } : o)) ?? null);
        return paid;
      },
      moveTab: async (orderIds, toTableId) => {
        await post("/api/pos/table", body({ action: "move", orderIds, toTableId }));
        const table = restaurant.tables.find((x) => x.id === toTableId);
        patch(orderIds, { tableId: toTableId, tableLabel: table?.label });
      },
      closeTab: async (orderIds) => {
        await post("/api/pos/table", body({ action: "close", orderIds }));
        patch(orderIds, { status: "completed", closedAt: new Date().toISOString() });
      },
      setOrderStatus: async (order, status) => {
        await updateOrderStatus(order, status);
        patch([order.id], { status });
      },
      finishCall: async (id) => {
        await finishServiceCall(id);
        setCalls((list) => list.filter((call) => call.id !== id));
      },
      addTables: staff
        ? undefined
        : async (count) => {
            await addRestaurantTables(restaurant, count, t("Table"));
            await refresh();
          },
      kotUrl: (id) => `${ROUTES.orderKot(id)}?auto=1`,
      receiptUrl: (id) => `${ROUTES.billPrint(id)}?auto=1`,
    };
  }, [restaurant, menu, orders, bills, calls, hasBilling, staffBills, staff, refresh]);

  if (error && !pos) {
    return <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>;
  }
  if (loading || (restaurant && !pos)) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      </div>
    );
  }
  return pos ? <PosScreen pos={pos} /> : null;
}
