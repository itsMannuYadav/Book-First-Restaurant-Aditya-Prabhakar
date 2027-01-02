"use client";

import { useEffect, useId, useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LOW_MESSAGES } from "@/constants/guest-messages";
import { t, tMessage } from "@/lib/i18n/owner";
import { ownerFetch } from "@/lib/owner/api-client";

/** Sends the bill from our number, so nobody has to open WhatsApp. Shows nothing where that isn't available. */
export function SendBill({ billId, phone: given = "", asked = false }: { billId: string; phone?: string; /** The guest gave this number for the bill themselves. */ asked?: boolean }) {
  const id = useId();
  const [left, setLeft] = useState<number | null>(null);
  const [phone, setPhone] = useState(given);
  const [agreed, setAgreed] = useState(asked);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let gone = false;
    // The ordinary WhatsApp button stays, so a failure here is no loss.
    ownerFetch<{ left: number | null }>("/api/billing/whatsapp").then((answer) => !gone && setLeft(answer.left), () => {});
    return () => {
      gone = true;
    };
  }, []);

  if (left === null) return null;

  async function send() {
    setBusy(true);
    try {
      const answer = await ownerFetch<{ left: number }>(`/api/billing/bills/${billId}/whatsapp`, { method: "POST", body: JSON.stringify({ phone, agreed }) });
      setLeft(answer.left);
      setSent(true);
      toast.success(t("Bill sent on WhatsApp"));
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="rounded-2xl border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <p className="font-semibold">{t("Send the bill for me")}</p>
      {left < 1 && !sent ? (
        <p className="mt-1 text-sm text-muted-foreground">{t("No WhatsApp messages left. The owner can buy more on the Plan page.")}</p>
      ) : (
        <>
          <label htmlFor={id} className="mt-2 block text-sm">{t("Guest’s WhatsApp number")}</label>
          <div className="mt-1 flex gap-2">
            <Input id={id} type="tel" inputMode="tel" autoComplete="off" maxLength={20} required value={phone} onChange={(e) => (setPhone(e.target.value), setSent(false), setAgreed(false))} />
            <Button type="submit" disabled={busy || sent || !agreed || left < 1}>
              <Send aria-hidden />
              {sent ? t("Sent") : busy ? t("Sending…") : t("Send")}
            </Button>
          </div>
          <label className="mt-1 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            {t("The guest agreed to get this bill on WhatsApp")}
          </label>
          {left <= LOW_MESSAGES ? <p className="text-sm font-medium text-amber-900">{t("Only {n} messages left.", { n: left })}</p> : null}
        </>
      )}
    </form>
  );
}
