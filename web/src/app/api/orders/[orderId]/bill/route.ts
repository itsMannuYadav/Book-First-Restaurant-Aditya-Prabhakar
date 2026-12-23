import { NextResponse } from "next/server";
import { getTableBill } from "@/lib/orders/table-bill-server";

export const runtime = "nodejs";

/** The whole table's bill, for a guest who ordered there. */
export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!orderId || orderId.length > 128 || !token || token.length > 128) {
    return NextResponse.json({ message: "Missing or invalid order credentials." }, { status: 401 });
  }
  try {
    const bill = await getTableBill(orderId, token);
    return bill ? NextResponse.json({ bill }) : NextResponse.json({ message: "No bill to show." }, { status: 404 });
  } catch (err) {
    console.error("[GET /api/orders/:id/bill]", err);
    return NextResponse.json({ message: "Unable to load the bill." }, { status: 500 });
  }
}
