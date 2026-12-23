"use client";

import { useDemo } from "@/features/demo/demo-provider";
import { OrdersBoardView } from "@/features/orders/components/orders-board";

export default function DemoOrdersPage() {
  const pos = useDemo();
  return (
    <OrdersBoardView
      restaurant={pos.restaurant}
      orders={pos.orders}
      kitchen={null}
      canPrint={false}
      setOrderStatus={pos.setOrderStatus}
      cookOrder={pos.startOrder}
    />
  );
}
