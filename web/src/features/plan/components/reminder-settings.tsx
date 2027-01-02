"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { saveReminders, type ReminderSettings } from "@/features/plan/lib/plan-client";
import { t, tMessage } from "@/lib/i18n/owner";
import { formatWhatsApp } from "@/lib/menu/whatsapp";

/** How to reach the owner about their plan. */
export function Reminders({ settings, onSaved }: { settings: ReminderSettings; onSaved: (next: ReminderSettings) => void }) {
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const saved = settings.whatsapp?.number ?? null;

  async function save(next: { email: boolean; whatsapp: string | null }) {
    setBusy(true);
    try {
      const fresh = await saveReminders(next);
      if (fresh) onSaved(fresh);
      toast.success(t("Saved"));
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
    } finally {
      setBusy(false);
    }
  }
  const email = settings.email ?? true;

  return (
    <section aria-labelledby="reminders-title" className="rounded-3xl bg-card p-4 shadow-[0_1px_4px_rgba(28,25,23,0.12)] sm:p-5">
      <h2 id="reminders-title" className="font-semibold">{t("Reminders and receipts")}</h2>
      {settings.email !== null ? (
        <label className="mt-3 flex min-h-11 items-center justify-between gap-4 text-sm">
          {t("By email, before an offer or trial ends")}
          <Switch checked={email} disabled={busy} onCheckedChange={(on) => void save({ email: on, whatsapp: saved })} />
        </label>
      ) : null}
      {settings.whatsapp && saved ? (
        <label className="flex min-h-11 items-center justify-between gap-4 text-sm">
          <span>
            {t("On WhatsApp")} <span className="text-muted-foreground">{formatWhatsApp(saved)}</span>
          </span>
          <Switch checked disabled={busy} onCheckedChange={() => void save({ email, whatsapp: null })} />
        </label>
      ) : settings.whatsapp ? (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (number.trim()) void save({ email, whatsapp: number });
          }}
        >
          <p className="w-full text-sm text-muted-foreground">{t("Payment receipts on WhatsApp, and a message before a trial or paid time ends. No ads.")}</p>
          <label className="min-w-0 flex-1 text-sm">
            {t("WhatsApp number")}
            <Input type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={(e) => setNumber(e.target.value)} className="mt-1" />
          </label>
          <Button type="submit" variant="outline" disabled={busy}>{t("Get updates")}</Button>
        </form>
      ) : null}
    </section>
  );
}
