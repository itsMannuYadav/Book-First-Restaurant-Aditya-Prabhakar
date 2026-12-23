"use client";

import { useState } from "react";
import { Check, ReceiptText } from "lucide-react";
import { PayOnline } from "@/features/menu-public/components/pay-online";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import type { LocalizeOrderLine } from "@/features/menu-public/lib/order-copy";
import type { Translate } from "@/lib/i18n/ui-strings";
import { upiPayUrl } from "@/lib/utils/upi";
import type { GuestTableBill } from "@/types";

/** Everything the table ate, whoever ordered it, and what it comes to. */
export function TableBill({
  bill,
  restaurantId,
  isDemo,
  upi,
  pay,
  t,
  localizeLine,
}: {
  bill: GuestTableBill;
  restaurantId: string;
  isDemo: boolean;
  upi?: { upiId: string; restaurantName: string };
  pay?: { orderId: string; accessToken: string; restaurantName: string; onPaid: () => void };
  t: Translate;
  localizeLine?: LocalizeOrderLine;
}) {
  const [asked, setAsked] = useState<"no" | "busy" | "yes" | "failed">("no");
  const price = (n: number) => formatPrice(bill.currency, n);
  const running = bill.bills.some((b) => !b.id);

  async function ask() {
    setAsked("busy");
    try {
      if (!isDemo) {
        const res = await fetch("/api/calls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restaurantId, tableId: bill.tableId, kind: "bill" }),
        });
        if (!res.ok) throw new Error();
      }
      setAsked("yes");
    } catch {
      setAsked("failed");
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--menu-muted)]">{t("tableBillBody", { table: bill.tableLabel })}</p>
      {bill.bills.map((b, i) => (
        <section key={b.id || "running"} className={i ? "border-t border-[var(--menu-border-muted)] pt-5" : undefined}>
          {b.part ? <h4 className="mb-1 font-semibold">{t("billPart", { n: b.part.index, total: b.part.count })}</h4> : null}
          <ul>
            {b.lines.map((line, k) => {
              const { name, detail } = line.id && localizeLine ? localizeLine(line) : line;
              return (
                <li key={k} className="flex justify-between gap-3 border-b border-dashed border-[var(--menu-border-muted)] py-2 text-sm">
                  <span>
                    {name} × {line.quantity}
                    {detail ? <span className="block text-xs text-[var(--menu-muted)]">{detail}</span> : null}
                  </span>
                  <span className="tabular-nums">{price(line.price * line.quantity)}</span>
                </li>
              );
            })}
          </ul>
          <dl className="mt-3 space-y-1 text-sm">
            {([["billDiscount", -b.discount], ["billGst", b.tax], ["billRound", b.roundOff]] as const).map(([label, amount]) =>
              amount ? (
                <div key={label} className="flex justify-between gap-3 text-[var(--menu-muted)]">
                  <dt>{t(label)}</dt>
                  <dd className="tabular-nums">{amount < 0 ? "−" : ""}{price(Math.abs(amount))}</dd>
                </div>
              ) : null,
            )}
            <div className="flex justify-between gap-3 text-base font-bold">
              <dt>{b.id ? t("total") : t("billSoFar")}</dt>
              <dd className="tabular-nums text-[var(--menu-accent)]">{price(b.total)}</dd>
            </div>
          </dl>
          {b.paid ? (
            <p className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-[var(--menu-pill)] py-3 text-sm font-semibold">
              <Check className="size-4" aria-hidden />
              {t("billPaid")}
            </p>
          ) : b.id && bill.online && pay ? (
            <PayOnline {...pay} billId={b.id} amount={price(b.total)} tableLabel={bill.tableLabel} t={t} />
          ) : b.id && upi ? (
            <a
              href={upiPayUrl({ upiId: upi.upiId, payeeName: upi.restaurantName, amount: b.total, note: bill.tableLabel })}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-xl bg-[var(--menu-accent)] text-sm font-bold text-[var(--menu-page)]"
            >
              {t("payByUpi", { amount: price(b.total) })}
            </a>
          ) : null}
        </section>
      ))}
      {bill.waiting ? <p className="text-sm text-[var(--menu-muted)]">{t("billWaiting")}</p> : null}
      {running ? (
        <div>
          <p className="text-sm text-[var(--menu-muted)]">{t("billNotFinal")}</p>
          {asked === "yes" ? (
            <p role="status" className="mt-3 rounded-xl bg-[var(--menu-pill)] px-4 py-3 text-center text-sm font-semibold">
              {isDemo ? t("callDemo") : t("callSent", { table: bill.tableLabel })}
            </p>
          ) : (
            <button
              type="button"
              disabled={asked === "busy"}
              onClick={() => void ask()}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--menu-border)] bg-[var(--menu-pill)] text-sm font-bold disabled:opacity-60"
            >
              <ReceiptText className="size-4" aria-hidden />
              {t("billAsk")}
            </button>
          )}
          {asked === "failed" ? <p role="alert" className="mt-2 text-center text-sm">{t("callFailed")}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
