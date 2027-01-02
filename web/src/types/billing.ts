export type BillStatus = "draft" | "finalized" | "paid" | "void";

export type BillDiscountType = "amount" | "percent";

export interface BillLineItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  /** quantity * unitPrice, rounded to 2dp. Stored so historical bills never drift. */
  amount: number;
}

export interface BillDiscount {
  type: BillDiscountType;
  /** Raw value the owner entered (a rupee amount, or a percent 0-100). */
  value: number;
  /** Resolved discount in currency, applied pre-tax. */
  amount: number;
}

export interface BillTax {
  /** Combined GST rate as a percent, e.g. 5 = 5%. */
  rate: number;
  /** Rendered as CGST + SGST halves on the invoice. */
  mode: "cgst_sgst";
  cgstAmount: number;
  sgstAmount: number;
  /** cgstAmount + sgstAmount. */
  amount: number;
}

/** Restaurant identity frozen onto the bill when it is finalized. */
export interface BillRestaurantSnapshot {
  name: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  gstin?: string;
  fssai?: string;
  upiId?: string;
}

/** "credit": on a regular's account (khata), paid later. */
export type PaymentMode = "cash" | "upi" | "card" | "other" | "credit";

export interface BillPayment {
  mode: PaymentMode;
  amount: number;
}

export interface Bill {
  id: string;
  restaurantId: string;
  ownerId: string;
  /** Null until finalized. Sequential per restaurant, gapless. */
  billNumber: number | null;
  /** Formatted label, e.g. "INV-2526-0007". Empty until finalized. */
  billLabel: string;
  /** Linked order, when the bill was generated from one. */
  orderId?: string | null;
  status: BillStatus;
  customerName?: string;
  customerPhone?: string;
  customerGstin?: string;
  lineItems: BillLineItem[];
  subtotal: number;
  discount: BillDiscount;
  /** Only on a bill made without internet, until it is sent. */
  discountReason?: string;
  /** The discount was the guest’s loyalty reward. */
  reward?: boolean;
  tax: BillTax;
  /** What rounding to the whole rupee added or took off. */
  roundOff: number;
  total: number;
  /** Table or "Takeaway"; empty for bills made by hand. */
  tableLabel?: string;
  currency: string;
  notes?: string;
  restaurantSnapshot: BillRestaurantSnapshot;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
  paidAt?: string;
  /** How the guest paid, recorded when the bill is marked paid. */
  /** The largest part when `payments` has several. */
  paymentMode?: PaymentMode;
  /** Set when paid in more than one part; adds up to the total. */
  payments?: BillPayment[];
  /** Bills made together from the same orders share a key: "bill 2 of 3". */
  splitKey?: string;
  splitIndex?: number;
  splitCount?: number;
  voidedAt?: string;
  /** Numbered by this device while it was offline, in its own series. */
  deviceNumber?: number;
  /** The browser's key for it: a bill made here before the server knew it had this as its id. */
  clientKey?: string;
  /** What the paper says, when it isn't `billLabel` (the answer got lost offline). */
  printedLabel?: string;
  /** Things the owner should look at, on a bill saved offline. */
  checks?: BillCheck[];
}

export type BillCheck =
  | "billed_twice"
  | "paid_twice"
  | "order_missing"
  | "items_differ"
  | "total_differs"
  | "gst_differs"
  | "price_differs"
  | "number_differs"
  | "number_used_twice"
  | "discount_high";

/** Shape the editor collects; server/lib computes money fields. */
export interface BillDraftInput {
  orderId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerGstin?: string;
  lineItems: Array<Pick<BillLineItem, "name" | "quantity" | "unitPrice">>;
  discount: Pick<BillDiscount, "type" | "value">;
  taxRate: number;
  notes?: string;
}

export interface BillTotals {
  subtotal: number;
  discount: BillDiscount;
  tax: BillTax;
  roundOff: number;
  total: number;
}
