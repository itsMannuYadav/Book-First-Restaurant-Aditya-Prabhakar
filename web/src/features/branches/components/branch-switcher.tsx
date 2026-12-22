"use client";

import { useEffect } from "react";
import { Store } from "lucide-react";
import { AppSelect } from "@/components/ui/app-select";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { BRANCH_CHANGED, branchLabel, openBranch } from "@/features/restaurant/lib/branch";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { t } from "@/lib/i18n/owner";

/** Says which branch is open, and opens another. Nothing for a single restaurant. */
export function BranchSwitcher({ className }: { className?: string }) {
  const { user } = useAuth();
  const { restaurant, branches, refresh } = useOwnerRestaurant();
  // A new name saved on the Restaurant page shows here too.
  useEffect(() => {
    const onChange = () => void refresh();
    window.addEventListener(BRANCH_CHANGED, onChange);
    return () => window.removeEventListener(BRANCH_CHANGED, onChange);
  }, [refresh]);

  if (!user || !restaurant || branches.length < 2) return null;
  return (
    <AppSelect
      aria-label={t("Branch")}
      value={restaurant.id}
      onValueChange={(id) => {
        if (id !== restaurant.id) openBranch(user.uid, id);
      }}
      options={branches.map((branch) => ({ value: branch.id, label: branchLabel(branch, branches) }))}
      leading={<Store className="size-4 shrink-0 text-primary" aria-hidden />}
      className={className}
    />
  );
}
