"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendPasswordReset } from "@/lib/supabase/auth";
import { getErrorMessage } from "@/lib/supabase/errors";

export function ForgotPassword({ email: typed, onBack }: { email: string; onBack: () => void }) {
  const [email, setEmail] = useState(typed);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await sendPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground">
        {sent ? "Check your email" : "Reset your password"}
      </h1>
      <p className="mt-1.5 text-muted-foreground">
        {sent ? (
          <>
            If <strong className="break-all text-foreground">{email.trim()}</strong> has an account, a link is on its way. Open it and choose a new
            password. It can take a minute, so look in spam too.
          </>
        ) : (
          "Type your email and we’ll send you a link to choose a new one."
        )}
      </p>
      {sent ? null : (
        <form className="mt-7 space-y-4" onSubmit={(event) => void onSubmit(event)}>
          <div className="space-y-2">
            <Label htmlFor="reset-email">Email</Label>
            <Input id="reset-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
          </div>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Sending…" : "Send the link"}
          </Button>
        </form>
      )}
      <Button variant="outline" size="lg" className="mt-4 w-full" onClick={onBack}>
        Back to sign in
      </Button>
    </div>
  );
}
