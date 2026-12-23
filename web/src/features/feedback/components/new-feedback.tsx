"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FeedbackList } from "@/features/feedback/components/feedback-list";
import { markSeen, newFeedback, type Feedback } from "@/lib/supabase/feedback";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

const SHOWN = 5;

/** On the owner's first page, until read. Give it a `key` per restaurant. */
export function NewFeedback({ restaurantId }: { restaurantId: string }) {
  const [list, setList] = useState<Feedback[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stale = false;
    newFeedback(restaurantId)
      .then((next) => !stale && setList(next))
      .catch(() => {
        // Not set up here.
      });
    return () => {
      stale = true;
    };
  }, [restaurantId]);
  if (!list.length) return null;
  const shown = list.slice(0, SHOWN);
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">{t("What guests said")}</h2>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void markSeen(shown.map((f) => f.id))
              .then(() => setList((now) => now.slice(shown.length)), (err) => toast.error(getErrorMessage(err)))
              .finally(() => setBusy(false));
          }}
        >
          {t("Mark as read")}
        </Button>
      </div>
      <FeedbackList list={shown} />
      {list.length > SHOWN ? <p className="pt-2 text-sm text-muted-foreground">{t("{n} more after these", { n: list.length - SHOWN })}</p> : null}
    </section>
  );
}
