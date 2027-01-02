"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n/owner";
import { changeOwnerPassword } from "@/lib/supabase/auth";
import { getErrorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";

/** Used in Settings and after the "forgot password" email. */
export function NewPasswordForm({ onDone, onCancel, className }: { onDone: () => void; onCancel?: () => void; className?: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 6) return setError(t("Password must be at least 6 characters"));
    if (password !== confirm) return setError(t("The two passwords don’t match."));
    setPending(true);
    try {
      await changeOwnerPassword(password);
      toast.success(t("Password changed"));
      onDone();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className={cn("space-y-3", className)}>
      <div className="space-y-1.5">
        <Label htmlFor="new-password">{t("New password")}</Label>
        <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={error ? true : undefined} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm-password">{t("Type it again")}</Label>
        <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={error ? true : undefined} />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t("Saving…") : t("Save password")}
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="lg" disabled={pending} onClick={onCancel}>
            {t("Cancel")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
