"use client";

import { useEffect } from "react";
import { LoadProblem } from "@/components/shared/load-problem";
import { isStaleFiles, reloadForNewFiles } from "@/lib/stale-files";

/** One broken page keeps the menu around it, and a way to carry on. */
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    reloadForNewFiles(error);
  }, [error]);
  return <LoadProblem onRetry={() => (isStaleFiles(error) ? window.location.reload() : retry())} />;
}
