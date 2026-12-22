"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useBill } from "@/features/billing/hooks/use-bill";
import { BillPrintView } from "@/features/billing/components/bill-print-view";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";

export default function BillPrintPage() {
  return (
    <Suspense>
      <BillPrint />
    </Suspense>
  );
}

function BillPrint() {
  const auto = useSearchParams().get("auto") === "1";
  const { billId } = useParams<{ billId: string }>();
  const { bill, loading, error } = useBill(billId);
  const { restaurant } = useOwnerRestaurant(bill?.restaurantId);

  if (loading) {
    return <div className="p-10 text-sm text-muted-foreground">Loading invoice…</div>;
  }
  if (error || !bill) {
    return <div className="p-10 text-sm text-destructive">Bill not found.</div>;
  }
  return (
    <BillPrintView bill={bill} reviewUrl={restaurant?.googleReviewUrl} auto={auto} />
  );
}
