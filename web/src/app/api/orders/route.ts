import { NextResponse } from "next/server";
import {
  placeOrder,
  placeOrderBodySchema,
} from "@/lib/orders/place-order";
import { isServerConfigured } from "@/lib/supabase/env";
import { clientIp } from "@/lib/utils/client-ip";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 32_768;

/** What the order form should ask: a number for the bill only where bills are made. */
export async function GET(request: Request) {
  const restaurantId = new URL(request.url).searchParams.get("restaurantId") ?? "";
  if (!restaurantId || restaurantId.length > 128 || !isServerConfigured()) return NextResponse.json({ bills: false }, { status: 400 });
  try {
    const { makesBills } = await import("@/lib/orders/bill-phone");
    return NextResponse.json({ bills: await makesBills(restaurantId) });
  } catch (err) {
    console.error("[GET /api/orders]", err);
    return NextResponse.json({ bills: false }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { code: "PAYLOAD_TOO_LARGE", message: "Request is too large." },
      { status: 413 },
    );
  }

  let json: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return NextResponse.json(
        { code: "PAYLOAD_TOO_LARGE", message: "Request is too large." },
        { status: 413 },
      );
    }
    json = JSON.parse(text) as unknown;
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid request body." },
      { status: 400 },
    );
  }

  const parsed = placeOrderBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION",
        message: parsed.error.issues[0]?.message ?? "Invalid order request.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await placeOrder(parsed.data, clientIp(request));
    if (!result.ok) {
      return NextResponse.json(
        {
          code: result.code,
          message: result.message,
          ...(result.meta ? { meta: result.meta } : {}),
        },
        { status: result.status },
      );
    }

    return NextResponse.json({
      orderId: result.orderId,
      accessToken: result.accessToken,
      shortCode: result.shortCode,
      total: result.total,
      currency: result.currency,
    });
  } catch (err) {
    console.error("[POST /api/orders]", err);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        message: "We couldn’t send your order. Please try again, or ask the staff.",
      },
      { status: 500 },
    );
  }
}
