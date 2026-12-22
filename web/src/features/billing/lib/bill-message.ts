import { money } from "@/features/pos/lib/pos";
import { normalizeWhatsApp, whatsappLink } from "@/lib/menu/whatsapp";
import type { Bill } from "@/types";

/** The bill as a WhatsApp message. */
export function billMessage(bill: Bill): string {
  const m = (n: number) => money(bill.currency, n);
  return [
    `*${bill.restaurantSnapshot.name}*`,
    `Bill ${bill.billLabel}`,
    "",
    ...bill.lineItems.map((line) => `${line.quantity} × ${line.name}: ${m(line.amount)}`),
    "",
    ...(bill.discount.amount > 0 ? [`Discount: −${m(bill.discount.amount)}`] : []),
    ...(bill.tax.amount > 0 ? [`GST ${bill.tax.rate}%: ${m(bill.tax.amount)}`] : []),
    `*Total: ${m(bill.total)}*${bill.status === "paid" ? " (paid)" : ""}`,
    ...(bill.restaurantSnapshot.gstin ? [`GSTIN: ${bill.restaurantSnapshot.gstin}`] : []),
    "",
    "Thank you for your visit.",
  ].join("\n");
}

/** Opens a chat with the guest, or lets staff pick the contact. */
export function billWhatsAppUrl(bill: Bill, phone?: string): string {
  const digits = normalizeWhatsApp(phone || bill.customerPhone);
  return digits ? whatsappLink(digits, billMessage(bill)) : `https://wa.me/?text=${encodeURIComponent(billMessage(bill))}`;
}
