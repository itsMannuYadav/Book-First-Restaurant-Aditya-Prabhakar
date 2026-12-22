export type OrderStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "ready"
  | "completed"
  | "cancelled";

/** Who sent it: a guest's phone, or staff at the till. */
export type OrderSource = "guest" | "staff";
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
  createdAt: string;
  updatedAt: string;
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
