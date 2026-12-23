export type OrderStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "ready"
  | "completed"
  | "cancelled";

/** Who sent it: a guest's phone, staff at the till, or a connected food app. */
export type OrderSource = "guest" | "staff" | "app";
export type OrderType = "dine_in" | "takeaway" | "delivery";

export interface OrderLineItem {
  /** Menu item id. */
  id: string;
  name: string;
  /** Unit price including the chosen variant and add-ons. */
  price: number;
  quantity: number;
  variantId?: string;
  addonIds?: string[];
  /** Human-readable choices, e.g. "Full · Extra cheese". */
  detail?: string;
  /** Waits in the kitchen until the waiter says so: mains after the starters. */
  later?: true;
  /** This dish is cooked; the rest of the order may not be. */
  done?: true;
}

export interface OrderGuestLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  distanceMeters: number;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  shortCode: string;
  tableId: string;
  tableLabel: string;
  items: OrderLineItem[];
  currency: string;
  total: number;
  status: OrderStatus;
  guestNote?: string;
  ownerNote?: string;
  /** Present when GPS was required/captured at order time. */
  guestLocation?: OrderGuestLocation;
  /** SHA-256 hex of the guest access token — never expose to clients. */
  accessTokenHash: string;
  clientIdempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: OrderStatusEvent[];
}

/** Safe fields returned to the guest via the status API. */
export interface GuestOrderView {
  id: string;
  shortCode: string;
  tableLabel: string;
  items: OrderLineItem[];
  currency: string;
  total: number;
  status: OrderStatus;
  guestNote?: string;
  ownerNote?: string;
  /** Set once the meal is over: they may say how it was, or already did. */
  feedback?: "open" | "sent";
  createdAt: string;
  updatedAt: string;
}

/** One bill, or what isn't on a bill yet, as the guests at the table see it. */
export interface GuestBill {
  /** "" until a real bill is made. */
  id: string;
  lines: Array<Pick<OrderLineItem, "id" | "name" | "detail" | "price" | "quantity">>;
  subtotal: number;
  discount: number;
  tax: number;
  roundOff: number;
  total: number;
  paid: boolean;
  /** Set when the table asked for separate bills. */
  part?: { index: number; count: number };
}

export interface GuestTableBill {
  tableId: string;
  tableLabel: string;
  currency: string;
  bills: GuestBill[];
  /** Something was sent that the restaurant hasn't accepted yet. */
  waiting: boolean;
  /** Bills can be paid on the phone, into the restaurant's account. */
  online?: boolean;
}

/** Kept for orders a connected partner sent. */
export interface ChannelInfo {
  /** The partner's own id for the order. */
  remoteId?: string;
  /** What the app's rider says to collect it. */
  pickupCode?: string;
  /** Where to, when the restaurant's own rider delivers. */
  address?: string;
  rider?: { name: string; phone: string; state: string };
  /** The customer asked the app to cancel; their words. */
  cancelAsked?: string;
}

/** Owner-facing order (no token hash). */
export interface OwnerOrderView {
  id: string;
  restaurantId: string;
  shortCode: string;
  tableId: string;
  tableLabel: string;
  items: OrderLineItem[];
  currency: string;
  total: number;
  status: OrderStatus;
  guestNote?: string;
  ownerNote?: string;
  guestLocation?: OrderGuestLocation;
  source: OrderSource;
  orderType: OrderType;
  customerName?: string;
  customerPhone?: string;
  /** "zomato", "swiggy"…: that app takes the money and makes the bill. */
  channel?: string;
  /** The app's order number. */
  channelRef?: string;
  channelInfo?: ChannelInfo;
  /** Staff member who keyed it in. */
  takenBy?: string;
  /** The bill this order is on. */
  billId?: string;
  /** Paid, or closed without a bill. */
  closedAt?: string;
  /** Who closed it without a bill. */
  closedBy?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: OrderStatusEvent[];
}

export type ServiceCallKind = "waiter" | "water" | "bill";

/** A guest asking for someone to come to their table. */
export interface ServiceCall {
  id: string;
  tableId: string;
  tableLabel: string;
  kind: ServiceCallKind;
  createdAt: string;
}

/** Money that didn't come in, and has to be explained. */
export type PosReasonKind = "void" | "discount" | "cancel" | "close";

export interface MoneyLogEntry {
  id: string;
  kind: PosReasonKind;
  label: string;
  amount: number;
  reason: string;
  /** Empty: the owner. */
  madeBy: string;
  madeAt: string;
}
