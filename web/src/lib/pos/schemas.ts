import { z } from "zod";
import { MAX_GUEST_NOTE_LENGTH, MAX_ORDER_LINE_ITEMS } from "@/constants/orders";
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
});
export type BillOrdersInput = z.infer<typeof billOrdersSchema>;

export const tableActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), restaurantId: id, orderIds, toTableId: z.string().min(1).max(64) }),
  z.object({ action: z.literal("close"), restaurantId: id, orderIds }),
]);
export type TableActionInput = z.infer<typeof tableActionSchema>;
