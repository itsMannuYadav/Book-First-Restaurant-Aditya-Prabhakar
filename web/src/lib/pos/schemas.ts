import { z } from "zod";
import { MAX_GUEST_NOTE_LENGTH, MAX_ORDER_LINE_ITEMS, MAX_QTY_PER_LINE } from "@/constants/orders";
import { MAX_ADDONS } from "@/lib/menu/choices";
import { orderItemsSchema } from "@/lib/orders/price-items";

const id = z.string().min(1).max(128);
const phone = z
  .string()
  .trim()
  .max(20)
  .regex(/^[+\d\s-]*$/, "Enter a valid phone number.");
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
    /** Same key = same order, so a retry on bad Wi-Fi never cooks twice. */
    key: z.uuid(),
    /** Set when it was taken without internet: what the kitchen already has. */
    offline: z
      .object({
        at: z.iso.datetime(),
        shortCode: z.string().regex(/^[A-Z0-9]{4}$/),
        tableLabel: z.string().max(60),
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
  .refine((v) => v.type !== "dine_in" || v.tableId, "Choose a table.");
export type StaffOrderInput = z.infer<typeof staffOrderSchema>;

export const billOrdersSchema = z.object({
  restaurantId: id,
  orderIds,
  discount: z.object({ type: z.enum(["amount", "percent"]), value: z.number().min(0).max(10_000_000) }),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: phone.optional(),
  /** Set when the guest has paid; left out to print the bill first. */
  paymentMode: z.enum(["cash", "upi", "card", "other"]).optional(),
  /** Same key = same bill, so a retry on bad Wi-Fi never bills twice. */
  key: z.uuid().optional(),
});
export type BillOrdersInput = z.infer<typeof billOrdersSchema>;

export const tableActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), restaurantId: id, orderIds, toTableId: z.string().min(1).max(64) }),
  z.object({ action: z.literal("close"), restaurantId: id, orderIds }),
]);
export type TableActionInput = z.infer<typeof tableActionSchema>;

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
      .array(z.object({ id: z.string().max(20), name: z.string().min(1).max(700), quantity: z.number().min(0).max(100_000), unitPrice: z.number().min(0).max(10_000_000) }))
      .min(1)
      .max(300),
    discount: billOrdersSchema.shape.discount,
    taxRate: z.number().min(0).max(100),
    total: z.number().min(0),
    customerName: z.string().max(80).optional(),
    customerPhone: phone.optional(),
    tableLabel: z.string().max(60).optional(),
    orderType: z.enum(["dine_in", "takeaway", "delivery"]),
    madeAt: z.iso.datetime(),
    paidAt: z.iso.datetime().optional(),
    paymentMode: billOrdersSchema.shape.paymentMode,
  })
  .refine((v) => Boolean(v.paidAt) === Boolean(v.paymentMode), "A paid bill needs a payment mode.");
export type OfflineBillInput = z.infer<typeof offlineBillSchema>;
