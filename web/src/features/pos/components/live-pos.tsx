"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { paidWith } from "@/features/billing/lib/payments";
import { financialYearKey, istNow } from "@/constants/billing";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import type { Booking } from "@/features/bookings/lib/bookings";
import { useKitchen } from "@/features/orders/hooks/use-kitchen";
import { startHeld, tickets } from "@/features/orders/lib/kitchen";
import { PosScreen } from "@/features/pos/components/pos-screen";
import { applyOps, offlineBill, offlineOrder, mergeOps, ordersAfterPayment, type Floor, type Op, type OpWork } from "@/features/pos/lib/outbox";
import { useNearby } from "@/features/pos/lib/nearby-work";
import type { Pos } from "@/features/pos/lib/pos";
import { forgetSent, prepareDevice, queue, queueBills, useOutbox, waitingOps } from "@/features/pos/lib/sync";
import { printSlip, printerSetup } from "@/features/printing/lib/printer";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { channelName } from "@/lib/channels/names";
import { loadWithCopy } from "@/lib/offline/cached";
import { isOfflineError, isOnline, reach, useOnline } from "@/lib/offline/connection";
import { kvGet, kvSet } from "@/lib/offline/db";
import { ownerFetch } from "@/lib/owner/api-client";
import { billsTables, listOpenBills, subscribeOpenBills } from "@/lib/supabase/bills";
import { addBooking, changeBooking, endBooking, subscribeBookings } from "@/lib/supabase/bookings";
import { listCategories } from "@/lib/supabase/categories";
import { getErrorMessage } from "@/lib/supabase/errors";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { getDiscountLimit } from "@/lib/supabase/money-log";
import { PlaceClosed } from "@/features/branches/components/place-closed";
import { listOwnerOrders, subscribeOwnerOrders, updateOrderStatus } from "@/lib/supabase/orders";
import { addRestaurantTables } from "@/lib/supabase/restaurants";
import { chargeBill, loadKhata } from "@/lib/supabase/khata";
import { saveTip, tipsReady } from "@/lib/supabase/feedback";
import { getGuestCard, saveOffers } from "@/lib/supabase/customers";
import { listDishesLeft, stockNotSetUp, type DishLeft } from "@/lib/supabase/stock";
import { finishServiceCall, listOpenCalls, subscribeServiceCalls } from "@/lib/supabase/service-calls";
import { t } from "@/lib/i18n/owner";
import type { Bill, Category, MenuItemRecord, OwnerOrderView } from "@/types";
import { useRetry } from "@/lib/hooks/use-retry";
import { LoadProblem } from "@/components/shared/load-problem";

const post = <T,>(path: string, body: unknown, signal: AbortSignal) =>
  ownerFetch<T>(path, { method: "POST", body: JSON.stringify(body), signal });

type Menu = { items: MenuItemRecord[]; categories: Category[] };
type Loaded = { [K in keyof Floor]: Floor[K] | null };

const NOTHING: Loaded = { orders: null, bills: null, calls: null };

/** Long enough for a normal load; after this the floor saved on this device shows. */
const COPY_AFTER_MS = 2_000;

export function LivePos() {
  const { restaurant, branches, loading, refresh } = useOwnerRestaurant();
  const { hasModule, staff, user } = useAuth();
  const hasBilling = hasModule("billing");
  const knowsGuests = hasBilling && hasModule("customers");
  const hasKhata = hasBilling && hasModule("khata");
  const hasBookings = hasModule("bookings");
  const courses = hasModule("kitchen");
  const restaurantId = restaurant?.id;
  const uid = user?.uid;
  const online = useOnline();
  const outbox = useOutbox();
  const nearby = useNearby();
  const { kitchen } = useKitchen(restaurantId);
  const [menu, setMenu] = useState<Menu | null>(null);
  /** The server's latest answers, or this device's copy of them. */
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  const [staffBills, setStaffBills] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tipsOn, setTipsOn] = useState(false);
  /** null until its SQL has run. */
  const [booked, setBooked] = useState<Booking[] | null>(null);
  const [discountLimit, setDiscountLimit] = useState<number | null>(null);
  /** Counted dishes; empty when nothing is counted. */
  const [dishesLeft, setDishesLeft] = useState<DishLeft[]>([]);

  const [menuError, setMenuError] = useState<string | null>(null);
  const loadMenu = useCallback(async () => {
    if (!restaurantId || !uid) return;
    try {
      await loadWithCopy<Menu>(
        `menu:${restaurantId}:${uid}`,
        async () => {
          const [items, categories] = await Promise.all([listMenuItems(restaurantId), listCategories(restaurantId)]);
          return { items, categories };
        },
        setMenu,
      );
      setMenuError(null);
    } catch (err) {
      setMenuError(getErrorMessage(err));
    }
  }, [restaurantId, uid]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void loadMenu();
  }, [loadMenu]);
  useRetry(menuError !== null, loadMenu);

  useEffect(() => {
    if (!restaurantId || !uid) return;
    let stopped = false;
    const stale = () => stopped;
    const floorKey = `floor:${restaurantId}:${uid}`;
    const showCopy = async () => {
      const copy = await kvGet<Floor>(floorKey);
      if (copy && !stopped) setLoaded((now) => ({ orders: now.orders ?? copy.orders, bills: now.bills ?? copy.bills, calls: now.calls ?? copy.calls }));
    };
    const copyTimer = window.setTimeout(() => void showCopy(), navigator.onLine && isOnline() ? COPY_AFTER_MS : 0);
    const show = (next: Partial<Loaded>) => {
      setLoaded((now) => ({ ...now, ...next }));
      setError(null);
    };

    if (hasBilling) {
      void prepareDevice(restaurantId);
      tipsReady().then((on) => !stopped && setTipsOn(on), () => {});
    }
    if (staff?.role === "cashier") {
      loadWithCopy(`discount-limit:${restaurantId}:${uid}`, async () => (await getDiscountLimit(restaurantId)) ?? null, setDiscountLimit, { stale }).catch(() => {});
    }
    if (!hasBilling) loadWithCopy(`bills-tables:${restaurantId}:${uid}`, () => billsTables(restaurantId), setStaffBills, { stale }).catch(() => {});

    const stops = [
      subscribeOwnerOrders(restaurantId, (orders) => show({ orders }), (message) => {
        void showCopy();
        setError(message);
      }),
      subscribeServiceCalls(restaurantId, (calls) => show({ calls })),
      subscribeBookings(restaurantId, setBooked),
      ...(hasBilling ? [subscribeOpenBills(restaurantId, (bills) => show({ bills }))] : []),
    ];
    return () => {
      stopped = true;
      window.clearTimeout(copyTimer);
      for (const stop of stops) stop();
    };
  }, [restaurantId, uid, hasBilling, staff?.role]);

  // Orders are what changes it, from this device or another.
  const stockOff = useRef(false);
  useEffect(() => {
    if (!restaurantId || !loaded.orders || !online || stockOff.current) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      listDishesLeft(restaurantId)
        .then((next) => !stale && setDishesLeft(next))
        .catch((err) => {
          stockOff.current = stockNotSetUp(err);
        });
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [restaurantId, loaded.orders, online]);

  // Kept the same between renders, so a number is looked up once.
  const guests = useMemo<Pos["guests"]>(
    () =>
      restaurantId && knowsGuests && online
        ? { card: (phone) => getGuestCard(restaurantId, phone), offers: (phone, yes) => saveOffers(restaurantId, phone, yes) }
        : undefined,
    [restaurantId, knowsGuests, online],
  );

  const khata = useMemo<Pos["khata"]>(
    () =>
      restaurantId && hasKhata && online
        ? {
            load: () => loadKhata(restaurantId),
            charge: async (bill, accountId) => {
              const paid = await chargeBill(restaurantId, accountId, bill.id);
              setLoaded((now) => {
                const bills = [paid, ...(now.bills ?? []).filter((b) => b.id !== paid.id)];
                return { ...now, bills, orders: now.orders && ordersAfterPayment(now.orders, bills, paid, paid.paidAt!) };
              });
              return paid;
            },
          }
        : undefined,
    [restaurantId, hasKhata, online],
  );

  const bookings = useMemo<Pos["bookings"]>(
    () =>
      restaurantId && hasBookings && booked && online
        ? {
            list: booked,
            add: async (booking) => {
              await addBooking(restaurantId, booking);
              setBooked((now) => [...(now ?? []).filter((b) => b.id !== booking.id), booking]);
            },
            change: async (booking) => {
              await changeBooking(booking);
              setBooked((now) => now?.map((b) => (b.id === booking.id ? booking : b)) ?? null);
            },
            end: async (id, how) => {
              await endBooking(id, how);
              setBooked((now) => now?.filter((b) => b.id !== id) ?? null);
            },
          }
        : undefined,
    [restaurantId, hasBookings, booked, online],
  );

  // The next opening without internet starts from here.
  const lastSaved = useRef("");
  useEffect(() => {
    if (!restaurantId || !uid || !loaded.orders) return;
    const copy: Floor = { orders: loaded.orders, bills: loaded.bills ?? [], calls: loaded.calls ?? [] };
    const text = JSON.stringify(copy);
    if (text === lastSaved.current) return;
    lastSaved.current = text;
    void kvSet(`floor:${restaurantId}:${uid}`, copy);
  }, [loaded, restaurantId, uid]);

  // Work that was just sent stays drawn on top until the lists include it.
  const { ops, sent, sending } = outbox;
  useEffect(() => {
    if (!restaurantId || !sent.length || sending || !online) return;
    let stopped = false;
    const sync = () =>
      Promise.all([listOwnerOrders(restaurantId), hasBilling ? listOpenBills(restaurantId) : [], listOpenCalls(restaurantId)])
        .then(([orders, bills, calls]) => {
          if (stopped) return;
          setLoaded({ orders, bills, calls });
          forgetSent(sent);
        })
        .catch(() => {});
    void sync();
    const retry = window.setInterval(sync, 15_000);
    return () => {
      stopped = true;
      window.clearInterval(retry);
    };
  }, [restaurantId, sent, sending, online, hasBilling]);

  const pos = useMemo<Pos | null>(() => {
    if (!restaurant || !menu || !loaded.orders) return null;
    const here = (op: Op) => op.restaurantId === restaurant.id;
    const floor = applyOps({ orders: loaded.orders, bills: loaded.bills ?? [], calls: loaded.calls ?? [] }, mergeOps([...sent, ...ops].filter(here), nearby.ops.filter(here)));
    // Shown at once; the live subscription brings everyone else up to date.
    const patch = (ids: string[], change: Partial<OwnerOrderView>) =>
      setLoaded((now) => ({ ...now, orders: now.orders?.map((o) => (ids.includes(o.id) ? { ...o, ...change } : o)) ?? null }));
    const keepBill = (bill: Bill) =>
      setLoaded((now) => ({ ...now, bills: [bill, ...(now.bills ?? []).filter((b) => b.id !== bill.id)] }));
    const body = (input: object) => ({ ...input, restaurantId: restaurant.id });
    const unsent = new Set([...ops, ...nearby.ops].flatMap((op) => (op.kind === "order" ? [op.order.id] : op.kind === "bill" ? [op.bill.id] : [])));

    /**
     * Asks the server; without an answer, saves the work on this device. While
     * older work waits, new work queues behind it: a bill must not overtake its order.
     */
    async function either<T>(ids: string[], direct: (signal: AbortSignal) => Promise<T>, save: () => Promise<T>): Promise<T> {
      if (!isOnline() || waitingOps().length || ids.some((id) => unsent.has(id))) return save();
      try {
        return await reach(direct);
      } catch (err) {
        if (isOfflineError(err)) return save();
        throw err;
      }
    }
    const unbilled = (ids: string[]) => {
      const orders = floor.orders.filter((o) => ids.includes(o.id));
      if (orders.some((o) => o.billId || o.closedAt)) throw new Error("This table was just billed.");
      return orders;
    };
    const save = async (work: OpWork) => void (await queue(restaurant.id, work));

    const onSale = new Map(dishesLeft.map((dish) => [dish.dishId, dish.onSale]));
    return {
      restaurant,
      ...menu,
      // The menu was loaded once; what sold out since comes with the stock.
      items: menu.items.map((item) => (onSale.has(item.id) ? { ...item, isAvailable: onSale.get(item.id)! } : item)),
      // Without internet other devices' orders are unknown: better no number than a wrong one.
      left: online ? new Map(dishesLeft.map((dish) => [dish.dishId, dish.left])) : undefined,
      ...floor,
      hasBilling,
      billsTables: hasBilling || staffBills,
      offline: !online,
      discountLimit: discountLimit ?? undefined,
      guests,
      courses,
      khata,
      bookings,
      saveTip: tipsOn && online ? saveTip : undefined,
      unsent,
      placeOrder: (input) =>
        either<OwnerOrderView & { unsent?: boolean }>(
          [],
          async (signal) => {
            const { order } = await post<{ order: OwnerOrderView }>("/api/pos/orders", body(input), signal);
            setLoaded((now) => ({ ...now, orders: [order, ...(now.orders ?? []).filter((o) => o.id !== order.id)] }));
            return order;
          },
          async () => {
            const order = offlineOrder(restaurant, menu.items, input, staff?.name ?? "", new Date().toISOString());
            await save({ kind: "order", order, input });
            return { ...order, unsent: true };
          },
        ),
      billOrders: (input) =>
        either(
          input.orderIds,
          async (signal) => {
            const { bill } = await post<{ bill: Bill }>("/api/pos/bill", body(input), signal);
            keepBill(bill);
            patch(input.orderIds, { billId: bill.id, ...(bill.paidAt ? { closedAt: bill.paidAt } : {}) });
            return bill;
          },
          async () => {
            // Only the server knows whether the reward is still there.
            if (input.discount.reward) throw new Error(t("No internet, so the reward can’t be checked. Try again, or take the reward off."));
            const orders = unbilled(input.orderIds);
            const [bill] = await queueBills(
              restaurant.id,
              financialYearKey(istNow()),
              { orderIds: input.orderIds, orderType: orders[0]?.orderType ?? "dine_in" },
              1,
              (numbered, at) => offlineBill(restaurant, orders, input, numbered, uid ?? "", at),
            );
            return bill;
          },
        ),
      splitBills: (input) =>
        either(
          input.orderIds,
          async (signal) => {
            const { bills } = await post<{ bills: Bill[] }>("/api/pos/split", body(input), signal);
            for (const bill of bills) keepBill(bill);
            patch(input.orderIds, { billId: bills[0].id });
            return bills;
          },
          () => {
            const orders = unbilled(input.orderIds);
            return queueBills(
              restaurant.id,
              financialYearKey(istNow()),
              { orderIds: input.orderIds, orderType: orders[0]?.orderType ?? "dine_in", partIds: input.parts.map((part) => part.key) },
              input.parts.length,
              (numbered, at, i) => {
                const { key, discount, lines } = input.parts[i];
                return offlineBill(restaurant, orders, { ...input, key, discount }, numbered, uid ?? "", at, {
                  lines, splitKey: input.key, index: i + 1, count: input.parts.length,
                });
              },
            );
          },
        ),
      payBill: (bill, payments) =>
        either<Bill>(
          [bill.id],
          async (signal) => {
            const { bill: paid } = await post<{ bill: Bill }>(`/api/billing/bills/${bill.id}/status`, { status: "paid", ...paidWith(payments) }, signal);
            setLoaded((now) => {
              const bills = [paid, ...(now.bills ?? []).filter((b) => b.id !== paid.id)];
              return { ...now, bills, orders: now.orders && ordersAfterPayment(now.orders, bills, paid, paid.paidAt!) };
            });
            return paid;
          },
          async () => {
            await save({ kind: "pay", billId: bill.id, billLabel: bill.billLabel, total: bill.total, mode: paidWith(payments).paymentMode, payments: paidWith(payments).payments });
            return { ...bill, status: "paid", paidAt: new Date().toISOString(), ...paidWith(payments) };
          },
        ),
      moveTab: (orderIds, toTableId) => {
        const tableLabel = restaurant.tables.find((x) => x.id === toTableId)?.label ?? "";
        return either(
          orderIds,
          async (signal) => {
            await post("/api/pos/table", body({ action: "move", orderIds, toTableId }), signal);
            patch(orderIds, { tableId: toTableId, tableLabel });
          },
          () => save({ kind: "move", orderIds, toTableId, tableLabel }),
        );
      },
      closeTab: (orderIds, reason) =>
        either(
          orderIds,
          async (signal) => {
            await post("/api/pos/table", body({ action: "close", orderIds, reason }), signal);
            patch(orderIds, { status: "completed", closedAt: new Date().toISOString() });
          },
          () => save({ kind: "close", orderIds, by: staff?.name ?? "", reason }),
        ),
      setOrderStatus: (order, status, reason) =>
        order.source === "app"
          // Saved here only, Zomato would think nobody took the order.
          ? reach(async () => {
              await updateOrderStatus(order, status);
              patch([order.id], { status });
            }).catch((err) => {
              throw isOfflineError(err)
                ? new Error(t("No internet, so {app} can’t be told. Do this in the {app} app.", { app: channelName(order.channel ?? "") }))
                : err;
            })
          : either(
          [order.id],
          async (signal) => {
            if (status === "cancelled") await post("/api/pos/table", body({ action: "cancel", orderIds: [order.id], reason }), signal);
            else await updateOrderStatus(order, status);
            patch([order.id], { status });
          },
          () => save({ kind: "status", orderId: order.id, to: status, reason }),
        ),
      startOrder: (order) =>
        either(
          [order.id],
          async (signal) => {
            await post("/api/pos/table", body({ action: "start", orderIds: [order.id] }), signal);
            patch([order.id], startHeld(order, new Date().toISOString()));
          },
          () => save({ kind: "start", orderId: order.id }),
        ),
      finishCall: (id) =>
        either(
          [],
          async () => {
            await finishServiceCall(id);
            setLoaded((now) => ({ ...now, calls: now.calls?.filter((call) => call.id !== id) ?? null }));
          },
          () => save({ kind: "call", callId: id }),
        ),
      addTables: staff
        ? undefined
        : async (count) => {
            await addRestaurantTables(restaurant, count, t("Table"));
            await refresh();
          },
      printKot: (order) => {
        for (const ticket of tickets(kitchen, order, t("Everything else"))) void printSlip(ticket, restaurant);
      },
      printBill: (bill) => {
        // The print page has the paper sizes; it needs the bill from the server.
        const page = printerSetup().mode === "window" && isOnline() && !unsent.has(bill.id) && !waitingOps().length;
        if (page) window.open(`${ROUTES.billPrint(bill.id)}?auto=1`, "_blank", "noreferrer");
        else void printSlip({ bill }, restaurant);
      },
    };
  }, [restaurant, menu, dishesLeft, loaded, ops, sent, online, guests, hasBilling, staffBills, staff, uid, refresh, discountLimit, kitchen, courses, khata, bookings, tipsOn, nearby.ops]);

  if (menuError && !pos) return <LoadProblem onRetry={loadMenu} detail={menuError} />;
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
  if (!pos) return null;
  return (
    <div className="space-y-6">
      {restaurant ? <PlaceClosed restaurant={restaurant} branches={branches} /> : null}
      <PosScreen pos={pos} />
    </div>
  );
}
