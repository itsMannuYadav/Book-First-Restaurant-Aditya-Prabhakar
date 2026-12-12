"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { KotPrintView } from "@/features/orders/components/kot-print-view";

export default function KotPrintPage() {
  const { orderId } = useParams<{ orderId: string }>();
  return (
    <Suspense fallback={null}>
      <KotPrintView orderId={orderId} />
    </Suspense>
  );
}
