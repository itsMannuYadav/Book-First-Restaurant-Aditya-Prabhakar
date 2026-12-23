"use client";

import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Field } from "@/features/stock/components/fields";
import { ownerFetch } from "@/lib/owner/api-client";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

type Setting = { ready: false } | { ready: true; keyId: string; webhookSecret: string };
const API = "/api/owner/online-payments";

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium">{label}</p>
      <div className="flex items-center gap-2 rounded-xl bg-muted py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 text-sm break-all">{value}</code>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={t("Copy {what}", { what: label })}
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => toast.success(t("Copied")),
              () => toast.error(t("Couldn’t copy. Select it and copy it.")),
            )
          }
        >
          <Copy aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/** The owner's own Razorpay account: guests pay into it, never through us. Give it a `key` per restaurant. */
export function OnlinePayments({ restaurantId }: { restaurantId: string }) {
  const [setting, setSetting] = useState<Setting | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const query = `${API}?restaurantId=${encodeURIComponent(restaurantId)}`;

  useEffect(() => {
    let stale = false;
    ownerFetch<Setting>(query)
      .then((next) => !stale && setSetting(next))
      .catch((err) => !stale && setError(getErrorMessage(err)));
    return () => {
      stale = true;
    };
  }, [query]);

  async function run(work: () => Promise<Setting>, done: string) {
    setBusy(true);
    try {
      setSetting(await work());
      setKeyId("");
      setKeySecret("");
      setStopping(false);
      toast.success(done);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!setting) return <Skeleton className="h-24 w-full" />;
  if (!setting.ready) {
    return <p className="text-sm text-muted-foreground">{t("Not switched on yet. Run {file} in Supabase first, then refresh.", { file: "20270107000000_online_payments.sql" })}</p>;
  }
  if (!setting.keyId) {
    return (
      <form
        className="space-y-4"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => ownerFetch<Setting>(API, { method: "PUT", body: JSON.stringify({ restaurantId, keyId, keySecret }) }), t("Guests can pay online now"));
        }}
      >
        <p className="text-sm text-muted-foreground">
          {t("In Razorpay, open Account & Settings, then API keys, and create a key. The money goes to your Razorpay account, and Razorpay takes its own fee.")}
        </p>
        <Field id="razorpay-id" label={t("Key ID")}>
          <Input id="razorpay-id" autoComplete="off" spellCheck={false} placeholder="rzp_live_…" value={keyId} onChange={(e) => setKeyId(e.target.value)} />
        </Field>
        <Field id="razorpay-secret" label={t("Key secret")} hint={t("Kept encrypted, and never shown again.")}>
          <Input id="razorpay-secret" type="password" autoComplete="new-password" value={keySecret} onChange={(e) => setKeySecret(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy || !keyId.trim() || !keySecret.trim()}>{busy ? t("Checking…") : t("Turn on")}</Button>
      </form>
    );
  }
  return (
    <div className="space-y-4">
      {setting.keyId.startsWith("rzp_test_") ? (
        <p role="note" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">
          {t("These are test keys: bills get marked as paid, but no money moves. Use live keys for real guests.")}
        </p>
      ) : (
        <p className="text-sm font-medium text-emerald-800">{t("On. Guests can pay a finished bill from their phone.")}</p>
      )}
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {t("One more step: in Razorpay, open Webhooks and add these two, with the event payment.captured. Then a bill is marked as paid even if the guest closes their phone.")}
        </p>
        <CopyRow label={t("Webhook link")} value={`${window.location.origin}/api/payments/razorpay/${restaurantId}`} />
        <CopyRow label={t("Webhook secret")} value={setting.webhookSecret} />
      </div>
      <Button variant="outline" disabled={busy} onClick={() => setStopping(true)}>{t("Turn off")}</Button>
      <ConfirmDialog
        open={stopping}
        onOpenChange={setStopping}
        title={t("Turn off online payments?")}
        description={t("Your keys are removed from here. A payment a guest is making right now would have to be checked in Razorpay.")}
        confirmLabel={t("Turn off")}
        cancelLabel={t("Cancel")}
        busy={busy}
        onConfirm={() => void run(() => ownerFetch<Setting>(query, { method: "DELETE" }), t("Online payments are off"))}
      />
    </div>
  );
}
