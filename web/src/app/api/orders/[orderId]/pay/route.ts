import { NextResponse } from "next/server";
import { z } from "zod";
import { OwnerAuthError } from "@/lib/owner/auth";
import { getTableBill, payableBill } from "@/lib/orders/table-bill-server";
import { limitKey, takeLimit } from "@/lib/security/limits";

export const runtime = "nodejs";
export const maxDuration = 30;

const id = z.string().min(1).max(128);
const bodySchema = z.object({
  token: id,
  billId: id,
  /** What Razorpay's window handed the phone; missing when starting to pay. */
  payment: z.object({ id: z.string().regex(/^pay_[A-Za-z0-9]{4,40}$/), signature: z.string().regex(/^[0-9a-f]{64}$/) }).optional(),
});

const refuse = (status: number, message: string) => NextResponse.json({ message }, { status });

/** Starts paying a bill of the guest's own table, or checks a payment just made. */
export async function POST(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || orderId.length > 128) return refuse(400, "Invalid request.");
  const { token, billId, payment } = parsed.data;
  try {
    const limit = await takeLimit(limitKey("pay", billId), 30, 10 * 60);
    if (!limit.ok) return refuse(429, "Too many tries. Please wait a few minutes.");
    const table = await getTableBill(orderId, token);
    const shown = table?.bills.find((b) => b.id === billId);
    if (!table || !shown) return refuse(404, "Bill not found.");
    if (shown.paid) return NextResponse.json({ state: "paid" });
    const bill = await payableBill(billId);
    const { finishPayment, startPayment } = await import("@/lib/payments/online");
    if (payment) return NextResponse.json({ state: await finishPayment(bill, payment.id, payment.signature) });
    return NextResponse.json(await startPayment(bill));
  } catch (err) {
    if (err instanceof OwnerAuthError) return refuse(err.status, err.message);
    console.error("[POST /api/orders/:id/pay]", err);
    return refuse(502, "Couldn’t start the payment.");
  }
}
