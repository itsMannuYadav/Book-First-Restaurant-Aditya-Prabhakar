import type { TipMode } from "@/lib/supabase/feedback";
import type { Bookings } from "@/features/bookings/lib/bookings";
import type { CreditState } from "@/features/khata/lib/khata";
import type {
  Bill,
  BillPayment,
  Category,
  MenuItemRecord,
  OrderStatus,
  OwnerOrderView,
  Restaurant,
  ServiceCall,
  ServiceCallKind,
} from "@/types";
import type { GuestCard } from "@/features/customers/lib/customers";
import type { BillOrdersInput, SplitOrdersInput, StaffOrderInput } from "@/lib/pos/schemas";

/**
 * Everything the floor screen shows and does. The dashboard backs it with the
 * database; the public demo backs it with sample data in memory.
 */
export type Pos = {
  restaurant: Restaurant;
  categories: Category[];
  items: MenuItemRecord[];
  /** Portions left, for dishes whose stock is counted. */
  left?: ReadonlyMap<string, number>;
  orders: OwnerOrderView[];
  /** Bills not paid yet, plus any just made. */
  bills: Bill[];
  calls: ServiceCall[];
  /** This person may make bills and take payment. */
  hasBilling: boolean;
  /** Someone here bills the tables, so a served table still owes money. */
  billsTables: boolean;
  /** `unsent`: saved on this device only, because there is no internet. */
  placeOrder: (input: Omit<StaffOrderInput, "restaurantId" | "offline">) => Promise<OwnerOrderView & { unsent?: boolean }>;
  billOrders: (input: Omit<BillOrdersInput, "restaurantId"> & { key: string }) => Promise<Bill>;
  /** Separate bills for the same orders, none paid yet. */
  splitBills: (input: Omit<SplitOrdersInput, "restaurantId">) => Promise<Bill[]>;
  /** One payment, or several that add up to the bill. */
  payBill: (bill: Bill, payments: BillPayment[]) => Promise<Bill>;
  moveTab: (orderIds: string[], toTableId: string) => Promise<void>;
  closeTab: (orderIds: string[], reason: string) => Promise<void>;
  /** `reason` when an order the kitchen has is cancelled. */
  setOrderStatus: (order: OwnerOrderView, status: OrderStatus, reason?: string) => Promise<void>;
  /** The most this person may take off a bill, in percent. */
  discountLimit?: number;
  /** Tells the kitchen to cook what was sent to wait. */
  startOrder: (order: OwnerOrderView) => Promise<void>;
  finishCall: (id: string) => Promise<void>;
  /** Guests known by their number. Missing without billing or internet, and in the demo. */
  guests?: {
    card: (phone: string) => Promise<GuestCard | null>;
    offers: (phone: string, yes: boolean) => Promise<void>;
  };
  /** Dishes can be sent to wait: starters first, mains later. */
  courses: boolean;
  /** Regulars who pay later. Missing without billing or internet, and in the demo. */
  khata?: {
    load: () => Promise<CreditState>;
    charge: (bill: Bill, accountId: string) => Promise<Bill>;
  };
  /** What a guest chose to leave on top, kept apart from the bill. Missing until its SQL ran, and offline. */
  saveTip?: (billId: string, amount: number, mode: TipMode) => Promise<void>;
  /** Booked tables and guests waiting. Missing until its SQL ran, and while practising. */
  bookings?: Bookings;
  /** Missing when this person may not set up tables. */
  addTables?: (count: number) => Promise<void>;
  /** Missing in the demo, which shows the slip on screen. */
  printKot?: (order: OwnerOrderView) => void;
  printBill?: (bill: Bill) => void;
  /** No internet: other devices don't see what is done here yet. */
  offline?: boolean;
  /** Orders and bills only this device knows about. */
  unsent?: ReadonlySet<string>;
};

export function money(currency: string, amount: number): string {
  return `${currency}${amount.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** What a guest asked for, in the owner's words. */
export const CALL_TEXT: Record<ServiceCallKind, string> = {
  waiter: "{table} is calling you",
  water: "{table} wants water",
  bill: "{table} wants the bill",
};
