"use client";

import { useState } from "react";
import { payInWindow } from "@/features/menu-public/lib/razorpay-window";
import type { Translate } from "@/lib/i18n/ui-strings";

type Answer = { state?: "paid" | "waiting" | "failed"; keyId?: string; orderId?: string; amount?: number };

/** Pays one bill into the restaurant's own account. Our server checks it, not the phone. */
export function PayOnline({
  orderId,
  accessToken,
  billId,
  amount,
  restaurantName,
  tableLabel,
  onPaid,
  t,
}: {
  orderId: string;
  accessToken: string;
  billId: string;
  /** As shown, with the currency. */
  amount: string;
  restaurantName: string;
  tableLabel: string;
  onPaid: () => void;
  t: Translate;
}) {
  const [state, setState] = useState<"idle" | "busy" | "waiting" | "failed">("idle");

  async function ask(payment?: { id: string; signature: string }): Promise<Answer> {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: accessToken, billId, payment }),
    });
    if (!res.ok) throw new Error();
    return (await res.json()) as Answer;
  }

  function show(answer: Answer) {
    if (answer.state === "failed") return setState("failed");
    setState("waiting");
    if (answer.state === "paid") onPaid();
  }

  async function pay() {
    setState("busy");
    let paid = null;
    try {
      const start = await ask();
      if (start.state) return show(start);
      paid = await payInWindow({ keyId: start.keyId!, orderId: start.orderId!, amount: start.amount!, name: restaurantName, description: tableLabel });
      if (!paid) return setState("idle");
      setState("waiting");
      show(await ask(paid));
    } catch {
      // Once money may have left, never say it failed: Razorpay tells us either way.
      setState(paid ? "waiting" : "failed");
    }
  }

  if (state === "waiting") {
    return <p role="status" className="mt-3 rounded-xl bg-[var(--menu-pill)] px-4 py-3 text-center text-sm font-semibold">{t("payChecking")}</p>;
  }
  return (
    <>
      <button
        type="button"
        disabled={state === "busy"}
        onClick={() => void pay()}
        className="mt-3 flex h-12 w-full items-center justify-center rounded-xl bg-[var(--menu-accent)] text-sm font-bold text-[var(--menu-page)] disabled:opacity-60"
      >
        {t("payOnline", { amount })}
      </button>
      {state === "failed" ? <p role="alert" className="mt-2 text-center text-sm">{t("payFailed")}</p> : null}
    </>
  );
}
