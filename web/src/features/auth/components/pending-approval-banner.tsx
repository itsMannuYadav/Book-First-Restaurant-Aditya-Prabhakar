"use client";

import { Clock3 } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { t } from "@/lib/i18n/owner";

export function isOwnerAwaitingApproval(input: {
  accountStatus?: string | null;
  approvalStatus?: string | null;
}): boolean {
  return (
    input.accountStatus === "pending" ||
    input.approvalStatus === "pending" ||
    input.approvalStatus === "rejected"
  );
}

/** One calm line for owners whose account is still being reviewed. */
export function PendingApprovalBanner() {
  const { profile } = useAuth();
  const { restaurant } = useOwnerRestaurant();

  const awaiting = isOwnerAwaitingApproval({
    accountStatus: profile?.accountStatus,
    approvalStatus: restaurant?.approvalStatus,
  });

  if (!awaiting) return null;

  const rejected = restaurant?.approvalStatus === "rejected";

  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-3 rounded-2xl bg-amber-100/70 px-4 py-3 text-sm text-amber-950"
    >
      <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <strong className="font-semibold">
          {rejected ? t("Not approved yet") : t("We’re reviewing your account.")}
        </strong>{" "}
        {rejected
          ? t("Please contact the My Menu team. Publishing stays locked until you’re approved.")
          : t("Set up your menu now. You can publish it as soon as we approve you.")}
      </p>
    </div>
  );
}
