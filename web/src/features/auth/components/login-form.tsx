"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ForgotPassword } from "@/features/auth/components/forgot-password";
import { GoogleAuthButton } from "@/features/auth/components/google-auth-button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { isAdminEmail } from "@/lib/admin/emails";
import { getErrorMessage } from "@/lib/supabase/errors";
import { loginSchema } from "@/lib/validators/forms";
import { cn } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
  const { signIn, signInGoogle, configured } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [forgot, setForgot] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    setPending(true);
    try {
      await signIn(parsed.data);
      router.replace(
        isAdminEmail(parsed.data.email) ? ROUTES.admin : ROUTES.dashboard,
      );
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

  if (forgot) return <ForgotPassword email={email} onBack={() => setForgot(false)} />;

  return (
    <div>
      <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground">
        Welcome back
      </h1>
      <p className="mt-1.5 text-muted-foreground">
        Sign in to manage your digital menu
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
          onClick={() => void onGoogle()}
        />

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-foreground/10" />
          <span>or email</span>
          <div className="h-px flex-1 bg-foreground/10" />
        </div>

        <form className="space-y-4" onSubmit={onSubmit}>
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
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="password">Password</Label>
              <button
                type="button"
                onClick={() => setForgot(true)}
                className="-my-2 rounded-md py-2 text-sm font-semibold text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                Forgot password?
              </button>
            </div>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || googlePending || !configured}
            className={cn(buttonVariants({ size: "lg" }), "w-full")}
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        No account?{" "}
        <Link
          href={ROUTES.signup}
          className="font-semibold text-brand-ink underline-offset-4 hover:underline"
        >
          Create one
        </Link>
      </p>
      <p className="mt-2 text-center text-sm text-muted-foreground">
        Staff member?{" "}
        <Link
          href={ROUTES.staffLogin}
          className="font-semibold text-brand-ink underline-offset-4 hover:underline"
        >
          Sign in with your PIN
        </Link>
      </p>
    </div>
  );
}
