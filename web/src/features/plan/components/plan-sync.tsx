"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import {
  fetchPlan,
  modulesDiffer,
  refreshClaims,
} from "@/features/plan/lib/plan-client";

/**
 * Once per dashboard visit, ask the server to settle the plan: a trial that
 * ended switches its add-on off. If anything changed, reload claims + profile.
 */
export function PlanSync() {
  const { user, profile, isAdmin, isStaff, refreshProfile } = useAuth();
  const done = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !profile || isAdmin || isStaff) return;
    if (done.current === user.uid) return;
    done.current = user.uid;
    void (async () => {
      try {
        const state = await fetchPlan();
        if (modulesDiffer(state.modules, profile.modules)) {
          await refreshClaims();
          await refreshProfile();
        }
      } catch {
        // Not critical — the next visit tries again.
      }
    })();
  }, [user, profile, isAdmin, isStaff, refreshProfile]);

  return null;
}
