import { Suspense } from "react";
import { PlanManager } from "@/features/plan/components/plan-manager";

export default function PlanPage() {
  return (
    <Suspense>
      <PlanManager />
    </Suspense>
  );
}
