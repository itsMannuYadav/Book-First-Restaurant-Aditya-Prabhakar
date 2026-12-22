"use client";

import { Suspense } from "react";
import { useDemo } from "@/features/demo/demo-provider";
import { PosScreen } from "@/features/pos/components/pos-screen";

export default function DemoTablesPage() {
  const pos = useDemo();
  return (
    <Suspense>
      <PosScreen pos={pos} />
    </Suspense>
  );
}
