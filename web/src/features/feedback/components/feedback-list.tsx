import { Star } from "lucide-react";
import type { Feedback } from "@/lib/supabase/feedback";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function FeedbackList({ list }: { list: Feedback[] }) {
  return (
    <ul className="divide-y divide-border">
      {list.map((f) => (
        <li key={f.id} className="py-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span role="img" aria-label={t("{n} out of 5", { n: f.rating })} className="flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className={cn("size-4 text-amber-600", n <= f.rating && "fill-current")} aria-hidden />
              ))}
            </span>
            <span className="text-sm text-muted-foreground">{f.tableLabel} · {when(f.at)}</span>
          </div>
          {f.note ? <p className="mt-1 text-sm break-words whitespace-pre-line">{f.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}
