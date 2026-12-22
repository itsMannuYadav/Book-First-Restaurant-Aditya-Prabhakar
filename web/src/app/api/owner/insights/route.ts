import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "menu");
    const { getOwnerInsights, getOwnerRestaurantId } = await import(
      "@/lib/insights/server"
    );
    const restaurant = await getOwnerRestaurantId(
      actor.accountUid,
      actor.staff?.restaurantId ?? new URL(request.url).searchParams.get("restaurantId"),
    );
    if (!restaurant) {
      return NextResponse.json(
        { code: "NO_RESTAURANT", message: "No restaurant found." },
        { status: 404 },
      );
    }
    const insights = await getOwnerInsights(restaurant.id, restaurant.currency);
    return NextResponse.json(insights, {
      headers: { "Cache-Control": "private, max-age=60" },
    });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
