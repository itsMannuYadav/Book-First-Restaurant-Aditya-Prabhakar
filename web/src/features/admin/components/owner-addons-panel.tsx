"use client";

import { ADD_ONS, ADD_ON_KEYS, addOnPhase, formatRupees, quoteBasket } from "@/constants/plan";
import { cn } from "@/lib/utils";
import type { AddOnKey, AddOnStates } from "@/types";

function fmt(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(iso),
  );
}

const PHASE_LABEL = {
  off: "Not used",
  trial: "On trial",
  paid: "Paid",
  manual: "On (set by admin)",
  expired: "Trial ended",
} as const;

/** Admin view of an owner's add-on trials, payment requests and paid dates. */
export function OwnerAddOnsPanel({
  addOns,
  busy,
  onMarkPaid,
}: {
  addOns: AddOnStates;
  busy: boolean;
  onMarkPaid: (key: AddOnKey, months: number) => void;
}) {
  const requested = ADD_ON_KEYS.filter((k) => addOns[k]?.requestedAt);
  const cycle = addOns[requested[0] ?? "orders"]?.requestedCycle ?? "monthly";
  const quote = quoteBasket(requested, cycle);

  return (
    <div className="rounded-2xl border border-border bg-white p-5">
      <h2 className="text-sm font-semibold text-foreground">Add-ons & payments</h2>
      {requested.length ? (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Payment requested for {requested.map((k) => ADD_ONS[k].name).join(", ")} ·{" "}
          {cycle} · {formatRupees(quote.total)}
          {quote.discount ? ` (after ${formatRupees(quote.discount)} basket discount)` : ""}. Collect it,
          then mark each one paid below.
        </p>
      ) : null}
      <ul className="mt-3 divide-y divide-border">
        {ADD_ON_KEYS.map((key) => {
          const state = addOns[key];
          const phase = addOnPhase(state);
          return (
            <li key={key} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="text-sm">
                <p className="font-medium text-foreground">
                  {ADD_ONS[key].name}{" "}
                  <span
                    className={cn(
                      "ml-1 rounded-full px-2 py-0.5 text-xs",
                      phase === "paid" || phase === "manual"
                        ? "bg-emerald-100 text-emerald-900"
                        : phase === "trial"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-foreground/5 text-muted-foreground",
                    )}
                  >
                    {PHASE_LABEL[phase]}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Trial ends {fmt(state?.trialEndsAt)} · Paid until {fmt(state?.paidUntil)}
                  {state?.requestedAt ? ` · Requested ${fmt(state.requestedAt)}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                {[1, 12].map((months) => (
                  <button
                    key={months}
                    type="button"
                    disabled={busy}
                    onClick={() => onMarkPaid(key, months)}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-foreground/5 disabled:opacity-50"
                  >
                    {months === 1 ? "+1 month paid" : "+1 year paid"}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
