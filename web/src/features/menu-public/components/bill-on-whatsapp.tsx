"use client";

import { useEffect, useId, useState } from "react";
import { MessageCircle } from "lucide-react";
import type { Translate } from "@/lib/i18n/ui-strings";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { saveGuestPhone } from "@/lib/orders/guest-phone";

const lastDigits = (phone: string) => phone.replace(/\D/g, "").slice(-4);

/** Lets a guest leave their number for the bill. Shows nothing where the restaurant makes no bills. */
export function BillOnWhatsApp({ orderId, accessToken, isDemo, given = "", t }: { orderId: string; accessToken: string; isDemo: boolean; /** Sample menu: the number typed while ordering. */ given?: string; t: Translate }) {
  const id = useId();
  /** Last digits of the saved number, "" before there is one, null where it isn't offered. */
  const [end, setEnd] = useState<string | null>(isDemo ? lastDigits(given) : null);
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "bad" | "failed">("idle");
  const path = `/api/orders/${encodeURIComponent(orderId)}/whatsapp`;

  useEffect(() => {
    if (isDemo) return;
    let gone = false;
    fetch(`${path}?token=${encodeURIComponent(accessToken)}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ end: string }>) : null))
      .then((data) => !gone && setEnd(data?.end ?? null))
      // Optional, so without an answer it just isn't there.
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [path, accessToken, isDemo]);

  if (end === null) return null;

  async function save(next: string) {
    if (next && !normalizeWhatsApp(next)) return setState("bad");
    setState("busy");
    try {
      if (isDemo) setEnd(lastDigits(next));
      else {
        const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: accessToken, phone: next }) });
        if (!res.ok) throw new Error();
        setEnd(((await res.json()) as { end: string }).end);
        saveGuestPhone(next);
      }
      setPhone("");
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  const problem = state === "bad" || state === "failed" ? (
    <p role="alert" id={`${id}-problem`} className="mt-2 text-sm font-medium">{t(state === "bad" ? "billWaBad" : "billWaFailed")}</p>
  ) : null;

  return (
    <section aria-labelledby={`${id}-title`} className="mt-4 rounded-2xl border border-[var(--menu-border-muted)] px-4 py-4">
      <h4 id={`${id}-title`} className="flex items-center gap-2 text-base font-semibold">
        <MessageCircle className="size-5 shrink-0 text-[var(--menu-accent)]" aria-hidden />
        {t("billWaTitle")}
      </h4>
      {end ? (
        <div className="mt-1 flex items-center justify-between gap-3">
          <p role="status" className="text-sm text-[var(--menu-muted)]">{t("billWaSaved", { end })}</p>
          <button type="button" disabled={state === "busy"} onClick={() => void save("")} className="min-h-11 shrink-0 px-2 text-sm font-semibold underline underline-offset-2 disabled:opacity-60">
            {t("billWaRemove")}
          </button>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (phone.trim()) void save(phone.trim());
          }}
        >
          <div className="mt-3 flex gap-2">
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              value={phone}
              aria-label={t("billWaNumber")}
              placeholder="98765 43210"
              aria-invalid={state === "bad"}
              aria-describedby={`${id}-note${problem ? ` ${id}-problem` : ""}`}
              onChange={(e) => {
                setPhone(e.target.value);
                setState("idle");
              }}
              className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--menu-border)] bg-[var(--menu-page)] px-3 text-base outline-none placeholder:text-[var(--menu-muted)] focus-visible:border-[var(--menu-accent)]"
            />
            <button type="submit" disabled={state === "busy" || !phone.trim()} className="h-11 shrink-0 rounded-full bg-[image:var(--menu-pill-active)] px-5 text-sm font-semibold text-[var(--menu-pill-active-text)] disabled:opacity-60">
              {t("billWaSave")}
            </button>
          </div>
          <p id={`${id}-note`} className="mt-2 text-xs text-[var(--menu-muted)]">{t("billWaNote")}</p>
        </form>
      )}
      {problem}
    </section>
  );
}
