"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readDraftName } from "@/features/marketing/lib/draft-name";
import { GoogleAuthButton } from "@/features/auth/components/google-auth-button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { getErrorMessage } from "@/lib/supabase/errors";
import { signupSchema } from "@/lib/validators/forms";
import { usePlatform } from "@/lib/platform/use-platform";
import { cn } from "@/lib/utils";

export function SignupForm() {
  const router = useRouter();
  const { signUp, signInGoogle, configured } = useAuth();
  const { autoApprove } = usePlatform();
  const [restaurantName, setRestaurantName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [checkEmail, setCheckEmail] = useState<string | null>(null);

  // Already typed on the landing page ("How it works"): don't ask twice.
  useEffect(() => {
    const draft = readDraftName();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage only exists in the browser
    if (draft) setRestaurantName((current) => current || draft);
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = signupSchema.safeParse({
      restaurantName,
      email,
      password,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    setPending(true);
    try {
      const result = await signUp(parsed.data);
      if (result.needsEmailConfirmation) {
        setCheckEmail(parsed.data.email);
        return;
      }
      router.replace(ROUTES.dashboard);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function onGoogle() {
    setError(null);
    setGooglePending(true);
    try {
      // Leaves the page for Google; Supabase brings the browser back to
      // /dashboard (admins are forwarded to /admin from there).
      await signInGoogle();
    } catch (err) {
      setError(getErrorMessage(err));
      setGooglePending(false);
    }
  }

  return (
    <div>
      <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground">
        Put your menu on your guests’ phones
      </h1>
      <p className="mt-1.5 text-muted-foreground">
        Create your account and start adding dishes right away.
      </p>

      {!configured ? (
        <p className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and
          NEXT_PUBLIC_SUPABASE_ANON_KEY to `.env.local` and restart the server.
        </p>
      ) : null}

      <div className="mt-7 space-y-4">
        <GoogleAuthButton
          pending={googlePending}
          disabled={!configured || pending}
          label="Sign up with Google"
          onClick={() => void onGoogle()}
        />

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-foreground/10" />
          <span>or email</span>
          <div className="h-px flex-1 bg-foreground/10" />
        </div>

        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-2">
            <Label htmlFor="restaurantName">Restaurant name</Label>
            <Input
              id="restaurantName"
              type="text"
              placeholder="e.g. Mannu Restaurant"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              autoComplete="organization"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              required
            />
          </div>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          {checkEmail ? (
            <p
              className="rounded-2xl border border-emerald-600/30 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-950"
              role="status"
            >
              Almost done — we sent a confirmation link to{" "}
              <strong>{checkEmail}</strong>. Open it to verify your email, then
              sign in.
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || googlePending || !configured}
            className={cn(buttonVariants({ size: "lg" }), "w-full")}
          >
            {pending ? "Creating…" : "Create account"}
          </button>
          <p className="text-center text-sm text-muted-foreground">
            {autoApprove
              ? "Free for your menu, no card needed. You can go live today."
              : "Build your menu now. Our team approves each new restaurant before its menu goes live."}
          </p>
        </form>
      </div>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={ROUTES.login}
          className="font-semibold text-brand-ink underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
