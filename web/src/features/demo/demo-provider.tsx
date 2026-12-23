"use client";

import { createContext, useContext } from "react";
import { useLocalPos, type LocalPos } from "@/features/demo/local-pos";
import { sampleBills, sampleCategories, sampleItems, sampleOrders, sampleRestaurant } from "@/features/demo/sample";
import type { ServiceCall } from "@/types";

const DemoContext = createContext<LocalPos | null>(null);

const start = () => ({
  orders: sampleOrders(),
  bills: sampleBills(),
  calls: [{ id: "call-1", tableId: "t7", tableLabel: "Table 7", kind: "water", createdAt: new Date(Date.now() - 60_000).toISOString() }] satisfies ServiceCall[],
});

/** The sample restaurant, alive in this tab only: refresh and it starts over. */
export function DemoProvider({ children }: { children: React.ReactNode }) {
  const pos = useLocalPos({ restaurant: sampleRestaurant, categories: sampleCategories, menu: sampleItems, start });
  return <DemoContext value={pos}>{children}</DemoContext>;
}

export function useDemo(): LocalPos {
  const pos = useContext(DemoContext);
  if (!pos) throw new Error("useDemo needs DemoProvider");
  return pos;
}
