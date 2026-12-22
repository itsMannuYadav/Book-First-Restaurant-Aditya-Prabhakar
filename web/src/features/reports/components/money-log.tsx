import { REASON_KIND_LABEL } from "@/lib/pos/reasons";
import { money } from "@/features/pos/lib/pos";
import { t } from "@/lib/i18n/owner";
import type { MoneyLogEntry } from "@/types";

const SHOWN = 8;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Who gave money away, how much and why; newest first. */
export function MoneyLog({ entries, currency }: { entries: MoneyLogEntry[]; currency: string }) {
  const row = (entry: MoneyLogEntry) => (
    <li key={entry.id} className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="font-medium break-words">
          {t(REASON_KIND_LABEL[entry.kind])} · {entry.label}
        </p>
        <p className="text-sm text-muted-foreground break-words">
          {entry.reason ? t(entry.reason) : t("No reason given")} · {entry.madeBy || t("Owner")} · {when(entry.madeAt)}
        </p>
      </div>
      <p className="shrink-0 font-semibold tabular-nums">{money(currency, entry.amount)}</p>
    </li>
  );
  return (
    <>
      <ul className="divide-y divide-border">{entries.slice(0, SHOWN).map(row)}</ul>
      {entries.length > SHOWN ? (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-semibold">{t("Show {n} more", { n: entries.length - SHOWN })}</summary>
          <ul className="divide-y divide-border">{entries.slice(SHOWN).map(row)}</ul>
        </details>
      ) : null}
    </>
  );
}
