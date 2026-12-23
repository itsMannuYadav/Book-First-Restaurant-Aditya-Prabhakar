"use client";

import { createContext, useContext } from "react";
import { useLocalPos, type LocalPos } from "@/features/demo/local-pos";
import { sampleBills, sampleCategories, sampleItems, sampleOrders, sampleRestaurant } from "@/features/demo/sample";
import type { ServiceCall } from "@/types";

const DemoContext = createContext<LocalPos | null>(null);

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const start = () => ({
  orders: sampleOrders(),
  bills: sampleBills(),
  calls: [{ id: "call-1", tableId: "t7", tableLabel: "Table 7", kind: "water", createdAt: ago(1) }] satisfies ServiceCall[],
  bookings: [
    { id: "b1", at: null, name: "Neha", phone: "", guests: 3, tableId: null, note: "", createdAt: ago(8) },
    { id: "b2", at: ago(-45), name: "Arjun", phone: "", guests: 6, tableId: "t9", note: "Birthday", createdAt: ago(600) },
  ],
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
