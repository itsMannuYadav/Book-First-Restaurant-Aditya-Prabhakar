"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/features/billing/lib/format";
import { listExtraPayments, markRefunded, type ExtraPayment } from "@/lib/supabase/online-payments";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

/** Paid online after the bill was already settled: someone is owed money. Give it a `key` per restaurant. */
export function ExtraPayments({ restaurantId, currency }: { restaurantId: string; currency: string }) {
  const [list, setList] = useState<ExtraPayment[]>([]);
  useEffect(() => {
    let stale = false;
    listExtraPayments(restaurantId)
      .then((next) => !stale && setList(next))
      .catch(() => {
        // Not set up here.
      });
    return () => {
      stale = true;
    };
  }, [restaurantId]);
  if (!list.length) return null;
  return (
    <ul className="space-y-2" aria-label={t("Paid twice")}>
      {list.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="min-w-0 flex-1 basis-64">
            <span className="block font-semibold">{t("{amount} came in online for {bill}, which was already settled.", { amount: formatMoney(currency, p.amount), bill: p.billLabel })}</span>
            {t("Refund it in Razorpay: payment {id}.", { id: p.paymentId })}
          </p>
          <Button
            variant="outline"
            onClick={() =>
              void markRefunded(p.id).then(
                () => setList((now) => now.filter((x) => x.id !== p.id)),
                (err) => toast.error(getErrorMessage(err)),
              )
            }
          >
            {t("I’ve refunded it")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
