import type {
  Bill,
  Category,
  MenuItemRecord,
  OrderStatus,
  OwnerOrderView,
  PaymentMode,
  Restaurant,
  ServiceCall,
  ServiceCallKind,
} from "@/types";
import type { BillOrdersInput, StaffOrderInput } from "@/lib/pos/schemas";

/**
 * Everything the floor screen shows and does. The dashboard backs it with the
 * database; the public demo backs it with sample data in memory.
 */
export type Pos = {
  restaurant: Restaurant;
  categories: Category[];
  items: MenuItemRecord[];
  orders: OwnerOrderView[];
  /** Bills not paid yet, plus any just made. */
  bills: Bill[];
  calls: ServiceCall[];
  /** This person may make bills and take payment. */
  hasBilling: boolean;
  /** Someone here bills the tables, so a served table still owes money. */
  billsTables: boolean;
  placeOrder: (input: Omit<StaffOrderInput, "restaurantId">) => Promise<OwnerOrderView>;
  billOrders: (input: Omit<BillOrdersInput, "restaurantId">) => Promise<Bill>;
  payBill: (bill: Bill, mode: PaymentMode) => Promise<Bill>;
  moveTab: (orderIds: string[], toTableId: string) => Promise<void>;
  closeTab: (orderIds: string[]) => Promise<void>;
  setOrderStatus: (order: OwnerOrderView, status: OrderStatus) => Promise<void>;
  finishCall: (id: string) => Promise<void>;
  /** Missing when this person may not set up tables. */
  addTables?: (count: number) => Promise<void>;
  /** Opens a print page; missing in the demo, which shows the slip on screen. */
  kotUrl?: (orderId: string) => string;
  receiptUrl?: (billId: string) => string;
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
