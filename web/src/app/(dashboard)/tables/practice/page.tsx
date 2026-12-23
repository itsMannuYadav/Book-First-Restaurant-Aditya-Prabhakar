import { Suspense } from "react";
import { Practice } from "@/features/pos/components/practice";

export default function PracticePage() {
  return (
    <Suspense>
      <Practice />
    </Suspense>
  );
}
