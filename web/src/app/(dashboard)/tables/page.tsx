import { Suspense } from "react";
import { LivePos } from "@/features/pos/components/live-pos";

export default function TablesPage() {
  return (
    <Suspense>
      <LivePos />
    </Suspense>
  );
}
