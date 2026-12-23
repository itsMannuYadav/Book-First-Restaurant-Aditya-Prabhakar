"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { getErrorMessage } from "@/lib/supabase/errors";
import { ownerFetch } from "@/lib/owner/api-client";
import { t } from "@/lib/i18n/owner";

type Setting = { ready: false } | { ready: true; on: boolean; email: string };

/** Yesterday's sales, cash difference and voids, waiting in the owner's inbox. Give it a `key` per restaurant. */
export function ReportEmail({ restaurantId }: { restaurantId: string }) {
  const { staff } = useAuth();
  const [setting, setSetting] = useState<Setting>({ ready: false });
  const [busy, setBusy] = useState(false);
  const owner = !staff;

  useEffect(() => {
    if (!owner) return;
    let stale = false;
    ownerFetch<Setting>(`/api/owner/report-email?restaurantId=${encodeURIComponent(restaurantId)}`)
      .then((next) => !stale && setSetting(next))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [owner, restaurantId]);

  if (!owner || !setting.ready) return null;

  async function act(action: "on" | "off" | "now", done: string) {
    setBusy(true);
    try {
      await ownerFetch("/api/owner/report-email", { method: "POST", body: JSON.stringify({ restaurantId, action }) });
      if (action !== "now") setSetting((s) => (s.ready ? { ...s, on: action === "on" } : s));
      toast.success(done);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
        <Mail className="size-5" aria-hidden />
        {t("Daily email")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("Sales, whether the cash adds up, and who took money off. Sent after midnight to {email}. Days without a sale are skipped.", { email: setting.email })}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {setting.on ? (
          <Button variant="outline" disabled={busy} onClick={() => void act("off", t("Daily email is off"))}>{t("Turn off")}</Button>
        ) : (
          <Button disabled={busy} onClick={() => void act("on", t("Daily email is on"))}>{t("Turn on")}</Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={() => void act("now", t("Sent. Look in your inbox, and in spam the first time."))}>
          {t("Send me one now")}
        </Button>
      </div>
    </section>
  );
}
