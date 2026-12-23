import { z } from "zod";
import { MAX_GUEST_NOTE_LENGTH, MAX_ORDER_LINE_ITEMS, MAX_QTY_PER_LINE } from "@/constants/orders";
import { MAX_ADDONS } from "@/lib/menu/choices";
import { MAX_PAYMENTS } from "@/features/billing/lib/payments";
import { APP_CHANNELS } from "@/lib/channels/names";
import { orderItemsSchema } from "@/lib/orders/price-items";
import { MAX_REASON } from "@/lib/pos/reasons";

/** Separate bills one table can be split into. */
export const MAX_SPLIT = 20;

const id = z.string().min(1).max(128);
const phone = z
  .string()
  .trim()
  .max(20)
  .regex(/^[+\d\s-]*$/, "Enter a valid phone number.");
const mode = z.enum(["cash", "upi", "card", "other"]);
/** One bill paid in several parts, e.g. some cash and the rest by UPI. */
export const paymentsSchema = z.array(z.object({ mode, amount: z.number().positive().max(100_000_000) })).min(2).max(MAX_PAYMENTS);
const orderIds = z.array(id).min(1).max(MAX_ORDER_LINE_ITEMS);

export const staffOrderSchema = z
  .object({
    restaurantId: id,
    type: z.enum(["dine_in", "takeaway", "delivery"]),
    tableId: z.string().max(64).optional(),
    items: orderItemsSchema,
    note: z.string().trim().max(MAX_GUEST_NOTE_LENGTH).optional(),
    customerName: z.string().trim().max(80).optional(),
    customerPhone: phone.optional(),
    /** Keyed in from a food app, with its order number and, if it differs from our menu, its amount. */
    app: z
      .object({
        channel: z.enum(APP_CHANNELS),
        ref: z.string().trim().min(1, "Enter the order number.").max(40),
        total: z.number().min(0).max(10_000_000).optional(),
      })
      .optional(),
    /** The kitchen has it, but waits for the waiter before cooking it. */
    later: z.boolean().optional(),
    /** Same key = same order, so a retry on bad Wi-Fi never cooks twice. */
    key: z.uuid(),
    /** Set when it was taken without internet: what the kitchen already has. */
    offline: z
      .object({
        at: z.iso.datetime(),
        shortCode: z.string().regex(/^[A-Z0-9]{4}$/),
        tableLabel: z.string().max(60),
        /** Who took it, when another device sends it for them. "" is the owner. */
        takenBy: z.string().max(80).optional(),
        lines: z
          .array(
            z.object({
              id: z.string().min(1).max(128),
              name: z.string().min(1).max(200),
              price: z.number().min(0).max(10_000_000),
              quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
              variantId: z.string().max(32).optional(),
              addonIds: z.array(z.string().max(32)).max(MAX_ADDONS).optional(),
              detail: z.string().max(400).optional(),
            }),
          )
          .min(1)
          .max(MAX_ORDER_LINE_ITEMS),
      })
      .optional(),
  })
  .refine((v) => v.type !== "dine_in" || v.tableId, "Choose a table.")
  .refine((v) => v.type !== "dine_in" || !v.app, "App orders are not for a table.");
export type StaffOrderInput = z.infer<typeof staffOrderSchema>;

export const reasonSchema = z.string().trim().max(MAX_REASON).optional();
const discount = z.object({
  type: z.enum(["amount", "percent"]),
  value: z.number().min(0).max(10_000_000),
  /** Why it was given; the screens insist, work saved by an older page may lack it. */
  reason: reasonSchema,
});

export const billOrdersSchema = z.object({
  restaurantId: id,
  orderIds,
  /** `reward`: the guest’s loyalty reward. The database checks it is due and sets the amount. */
  discount: discount.extend({ reward: z.literal(true).optional() }),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: phone.optional(),
  /** Set when the guest has paid; left out to print the bill first. */
  paymentMode: mode.optional(),
  /** Same key = same bill, so a retry on bad Wi-Fi never bills twice. */
  key: z.uuid().optional(),
});
export type BillOrdersInput = z.infer<typeof billOrdersSchema>;

const billLine = z.object({
  id: z.string().max(20),
  name: z.string().min(1).max(700),
  quantity: z.number().min(0).max(100_000),
  unitPrice: z.number().min(0).max(10_000_000),
});

/** Separate bills for the same orders, one per guest. */
export const splitOrdersSchema = z.object({
  restaurantId: id,
  orderIds,
  customerName: billOrdersSchema.shape.customerName,
  customerPhone: phone.optional(),
  /** Same key = same bills, so a retry never bills twice. */
  key: z.uuid(),
  parts: z
    .array(
      z.object({
        key: z.uuid(),
        lines: z.array(billLine.extend({ quantity: z.number().int().min(1).max(100_000) })).min(1).max(300),
        discount,
      }),
    )
    .min(2)
    .max(MAX_SPLIT),
});
export type SplitOrdersInput = z.infer<typeof splitOrdersSchema>;

export const tableActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), restaurantId: id, orderIds, toTableId: z.string().min(1).max(64) }),
  z.object({ action: z.literal("close"), restaurantId: id, orderIds, reason: reasonSchema }),
  z.object({ action: z.literal("cancel"), restaurantId: id, orderIds: orderIds.max(1), reason: reasonSchema }),
  z.object({ action: z.literal("start"), restaurantId: id, orderIds: orderIds.max(1) }),
  /** These dishes of the order are cooked. */
  z.object({ action: z.literal("cooked"), restaurantId: id, orderIds: orderIds.max(1), itemIds: orderIds }),
]);
export type TableActionInput = z.infer<typeof tableActionSchema>;

export const appOrderStatusSchema = z.object({
  orderId: id,
  status: z.enum(["confirmed", "ready", "completed", "cancelled"]),
});

/** A bill a device numbered and printed by itself. */
export const offlineBillSchema = z
  .object({
    restaurantId: id,
    key: z.uuid(),
    device: z.number().int().min(1).max(9999),
    number: z.number().int().min(1).max(999_999),
    fyKey: z.string().regex(/^\d{4}$/),
    orderIds,
    lines: z
      .array(billLine)
      .min(1)
      .max(300),
    discount,
    taxRate: z.number().min(0).max(100),
    total: z.number().min(0),
    customerName: z.string().max(80).optional(),
    customerPhone: phone.optional(),
    tableLabel: z.string().max(60).optional(),
    orderType: z.enum(["dine_in", "takeaway", "delivery"]),
    madeAt: z.iso.datetime(),
    paidAt: z.iso.datetime().optional(),
    paymentMode: billOrdersSchema.shape.paymentMode,
    /** One of several bills for the same orders. */
    split: z.object({ key: z.uuid(), index: z.number().int().min(1).max(MAX_SPLIT), count: z.number().int().min(2).max(MAX_SPLIT) }).optional(),
  })
  .refine((v) => Boolean(v.paidAt) === Boolean(v.paymentMode), "A paid bill needs a payment mode.");
export type OfflineBillInput = z.infer<typeof offlineBillSchema>;
