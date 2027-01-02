"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FREE_PER_MONTH, LOW_MESSAGES, MESSAGE_PACKS, type GuestMessages, type PackSize } from "@/constants/guest-messages";
import { formatRupees } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { formatDate } from "@/features/plan/lib/dates";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

const STATE = { sent: "Sent", delivered: "Delivered", failed: "Not delivered, not counted" } as const;
const number = (n: number) => n.toLocaleString("en-IN");

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-muted p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-heading text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

const Title = () => (
  <h2 id="guest-messages-title" className="flex items-center gap-2 font-semibold">
    <MessageCircle className="size-5 text-primary" aria-hidden />
    {t("Bills to guests on WhatsApp")}
  </h2>
);

const CARD = "rounded-3xl bg-card p-4 shadow-[0_1px_4px_rgba(28,25,23,0.12)] sm:p-5";

/** Shown until our side is set up, so owners know it is on its way. Nothing in it can be pressed. */
export function GuestMessagesSoon() {
  return (
    <section aria-labelledby="guest-messages-title" className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Title />
        <span className="flex gap-1.5">
          <span className="rounded-full bg-brand-tint px-2.5 py-1 text-xs font-semibold text-primary">{t("Launch offer")}</span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{t("Coming soon")}</span>
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("We’ll send the bill to your guest’s WhatsApp in one tap. {n} free every month with table ordering or GST billing.", { n: FREE_PER_MONTH })}
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 opacity-60">
        {MESSAGE_PACKS.map((pack) => (
          <li key={pack.messages} className="rounded-2xl border-2 border-dashed border-border p-3">
            <PackPrice pack={pack} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PackPrice({ pack }: { pack: (typeof MESSAGE_PACKS)[number] }) {
  return (
    <>
      <span className="block text-sm">{t("{n} messages", { n: number(pack.messages) })}</span>
      <span className="block text-lg font-bold">{formatRupees(pack.price)}</span>
      <span className="block text-xs text-muted-foreground">{t("Just 25 paise each")}</span>
    </>
  );
}

/** Bills sent to guests on WhatsApp: what is left, what was used, and more to buy. */
export function GuestMessagesCard({ messages, busy, onBuy }: { messages: GuestMessages; busy: boolean; onBuy: (size: PackSize) => void }) {
  const [size, setSize] = useState<PackSize>(MESSAGE_PACKS[0].messages);
  const { included, canBill, free, pack, month, spent, history } = messages;
  const price = MESSAGE_PACKS.find((p) => p.messages === size)!.price;

  return (
    <section aria-labelledby="guest-messages-title" className={CARD}>
      <Title />
      <p className="mt-1 text-sm text-muted-foreground">
        {t("{n} free every month with table ordering or GST billing, and {n} in all during a free trial. Only delivered messages count.", { n: FREE_PER_MONTH })}
      </p>

      {!included ? (
        <p className="mt-3 rounded-2xl bg-muted p-3 text-sm">
          {t("Switched off for now. Choose table ordering or GST billing above to switch it back on.")}
          {pack ? ` ${t("Your {n} bought messages are kept.", { n: number(pack) })}` : ""}
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={t("Free left")} value={number(free)} />
            <Stat label={t("Bought, left")} value={number(pack)} />
            <Stat label={t("Sent this month")} value={number(month)} />
            <Stat label={t("Spent on packs")} value={formatRupees(spent)} />
          </dl>
          {!canBill ? (
            <p className="mt-3 text-sm">{t("You need GST billing to make a bill you can send.")}</p>
          ) : free + pack <= LOW_MESSAGES ? (
            <p role="status" className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              {free + pack ? t("Only {n} messages left.", { n: free + pack }) : t("No messages left. Buy a pack to keep sending.")}
            </p>
          ) : null}

          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">
              {t("Need more?")}
              <span className="ml-2 rounded-full bg-brand-tint px-2.5 py-1 text-xs text-primary">{t("Launch offer")}</span>
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {MESSAGE_PACKS.map((option) => (
                <label
                  key={option.messages}
                  className={cn(
                    "cursor-pointer rounded-2xl border-2 p-3 has-focus-visible:ring-3 has-focus-visible:ring-ring/40",
                    size === option.messages ? "border-brand bg-brand-tint" : "border-border",
                  )}
                >
                  <input type="radio" name="message-pack" className="sr-only" checked={size === option.messages} onChange={() => setSize(option.messages)} />
                  <PackPrice pack={option} />
                </label>
              ))}
            </div>
            <Button size="lg" className="mt-3 h-12 w-full sm:w-auto" disabled={busy} onClick={() => onBuy(size)}>
              {t("Pay {amount}", { amount: formatRupees(price) })}
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">{t("Pay once. Nothing more to pay later, and your messages never expire.")}</p>
          </fieldset>

          {history.length ? (
            <details className="mt-4 text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t("Last messages sent")}</summary>
              <ul className="divide-y divide-border">
                {history.map((row) => (
                  <li key={row.id} className="flex justify-between gap-3 py-2">
                    <span>
                      {formatDate(row.at)} · <span className="tabular-nums">••••{row.phoneEnd}</span>
                    </span>
                    <span className="text-right text-muted-foreground">
                      {t(STATE[row.state])} · {row.source === "free" ? t("Free message") : t("From a pack")}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : canBill ? (
            <p className="mt-3 text-sm">
              <Link href={ROUTES.billing} className="underline underline-offset-2">{t("Open a bill to send your first one")}</Link>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
