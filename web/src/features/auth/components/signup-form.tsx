"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleAuthButton } from "@/features/auth/components/google-auth-button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { getErrorMessage } from "@/lib/supabase/errors";
import { signupSchema } from "@/lib/validators/forms";
import { cn } from "@/lib/utils";

export function SignupForm() {
  const router = useRouter();
  const { signUp, signInGoogle, configured } = useAuth();
  const [restaurantName, setRestaurantName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [checkEmail, setCheckEmail] = useState<string | null>(null);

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
      <Link
        href={ROUTES.home}
        className="mb-6 block font-[family-name:var(--font-serif-display)] text-2xl font-bold text-[#14110e] lg:hidden"
      >
        {BRAND.name}
      </Link>
      <h1 className="font-[family-name:var(--font-serif-display)] text-2xl font-bold tracking-tight text-[#14110e]">
        Create your workspace
      </h1>
      <p className="mt-1 text-sm text-[#7a7164]">
        Set up your restaurant and start building your menu
      </p>
      <p className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">
        After you sign up, your account waits for <strong>team approval</strong>
        . You can edit everything as a draft right away — publishing unlocks
        once we approve you.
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

        <div className="flex items-center gap-3 text-xs text-[#7a7164]">
          <div className="h-px flex-1 bg-[#14110e]/10" />
          <span>or email</span>
          <div className="h-px flex-1 bg-[#14110e]/10" />
        </div>

        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-2">
            <Label htmlFor="restaurantName">Restaurant name</Label>
            <Input
              id="restaurantName"
              type="text"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              autoComplete="organization"
              className="h-10 bg-white"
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
              className="h-10 bg-white"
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
              className="h-10 bg-white"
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
            className={cn(
              buttonVariants({ size: "lg" }),
              "w-full bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
            )}
          >
            {pending ? "Creating…" : "Create account"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-center text-sm text-[#7a7164]">
        Already have an account?{" "}
        <Link
          href={ROUTES.login}
          className="font-medium text-[#14110e] underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
