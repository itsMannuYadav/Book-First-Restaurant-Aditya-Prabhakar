"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Delete, Loader2 } from "lucide-react";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { STAFF_ROLES } from "@/constants/staff";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import {
  fetchStaffRoster,
  signInStaff,
  type StaffRosterEntry,
} from "@/lib/firebase/staff";
import { cn } from "@/lib/utils";

const CODE_KEY = "df:staff-code";
const dark = "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]";

type Roster = { restaurantName: string; staff: StaffRosterEntry[] };

/**
 * Staff sign-in for a shared restaurant phone or tablet: restaurant code once
 * (remembered), then tap your name and punch in your PIN.
 */
export function StaffLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isStaff, homePath, loading: authLoading } = useAuth();

  const [code, setCode] = useState("");
  const [roster, setRoster] = useState<Roster | null>(null);
  const [picked, setPicked] = useState<StaffRosterEntry | null>(null);
  const [pin, setPin] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRoster = useCallback(async (value: string) => {
    setPending(true);
    setError(null);
    try {
      const next = await fetchStaffRoster(value);
      setRoster(next);
      window.localStorage.setItem(CODE_KEY, value.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restaurant not found.");
    } finally {
      setPending(false);
    }
  }, []);

  useEffect(() => {
    const initial = params.get("code") || window.localStorage.getItem(CODE_KEY) || "";
    if (!initial) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill remembered code
    setCode(initial);
    void loadRoster(initial);
  }, [params, loadRoster]);

  // Already signed in as staff on this device: go to work.
  useEffect(() => {
    if (!authLoading && user && isStaff) router.replace(homePath);
  }, [authLoading, user, isStaff, homePath, router]);

  const submit = useCallback(
    async (fullPin: string) => {
      if (!picked) return;
      setPending(true);
      setError(null);
      try {
        await signInStaff({ code, staffId: picked.id, pin: fullPin });
        // The auth listener loads the staff session; the effect above redirects.
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not sign in.");
        setPin("");
      } finally {
        setPending(false);
      }
    },
    [code, picked],
  );

  function press(digit: string) {
    if (pending) return;
    setError(null);
    setPin((prev) => (prev.length >= 6 ? prev : prev + digit));
  }

  return (
    <div>
      <Link
        href={ROUTES.home}
        className="mb-6 block font-[family-name:var(--font-serif-display)] text-2xl font-bold text-[#14110e] lg:hidden"
      >
        {BRAND.name}
      </Link>

      {!roster ? (
        <>
          <h1 className="font-[family-name:var(--font-serif-display)] text-2xl font-bold tracking-tight text-[#14110e]">
            Staff sign in
          </h1>
          <p className="mt-1 text-sm text-[#7a7164]">
            Enter the restaurant code your owner gave you.
          </p>
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) void loadRoster(code);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="staff-code">Restaurant code</Label>
              <Input
                id="staff-code"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="cafe-aroma"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <button
              type="submit"
              disabled={pending || !code.trim()}
              className={cn(buttonVariants({ size: "lg" }), "w-full", dark)}
            >
              {pending ? "Checking…" : "Continue"}
            </button>
          </form>
        </>
      ) : !picked ? (
        <>
          <p className="text-xs font-medium tracking-wide text-[#8a8173] uppercase">
            {roster.restaurantName}
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-serif-display)] text-2xl font-bold tracking-tight text-[#14110e]">
            Who’s working?
          </h1>
          {roster.staff.length === 0 ? (
            <p className="mt-4 text-sm text-[#7a7164]">
              No staff added yet. Ask the owner to add you under Staff.
            </p>
          ) : (
            <ul className="mt-6 grid grid-cols-2 gap-3">
              {roster.staff.map((member) => (
                <li key={member.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(member);
                      setPin("");
                      setError(null);
                    }}
                    className="flex w-full flex-col items-center gap-2 rounded-2xl border border-[#14110e]/10 bg-white px-3 py-4 transition-colors hover:border-[#14110e]/40"
                  >
                    <span className="grid size-12 place-items-center rounded-full bg-[#14110e] text-lg font-semibold text-[#e6c875]">
                      {member.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="text-sm font-semibold text-[#14110e]">{member.name}</span>
                    <span className="text-xs text-[#7a7164]">
                      {STAFF_ROLES[member.role]?.label ?? ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="mt-6 text-sm text-[#7a7164] underline-offset-4 hover:underline"
            onClick={() => {
              window.localStorage.removeItem(CODE_KEY);
              setRoster(null);
              setCode("");
            }}
          >
            Not {roster.restaurantName}? Change restaurant
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="inline-flex items-center gap-1 text-sm text-[#7a7164] hover:text-[#14110e]"
          >
            <ArrowLeft className="size-4" /> Back
          </button>
          <h1 className="mt-3 font-[family-name:var(--font-serif-display)] text-2xl font-bold tracking-tight text-[#14110e]">
            Hi {picked.name}, enter your PIN
          </h1>
          <div className="mt-6 flex justify-center gap-3" aria-live="polite" aria-label={`${pin.length} digits entered`}>
            {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "size-3.5 rounded-full border-2 border-[#14110e]",
                  i < pin.length ? "bg-[#14110e]" : "bg-transparent",
                )}
              />
            ))}
          </div>
          {error ? <p className="mt-4 text-center text-sm text-destructive">{error}</p> : null}
          <div className="mx-auto mt-6 grid max-w-72 grid-cols-3 gap-3">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => press(d)}
                className="h-14 rounded-2xl bg-white text-xl font-semibold text-[#14110e] shadow-sm active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              aria-label="Delete last digit"
              onClick={() => setPin((prev) => prev.slice(0, -1))}
              className="grid h-14 place-items-center rounded-2xl text-[#5c554a]"
            >
              <Delete className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => press("0")}
              className="h-14 rounded-2xl bg-white text-xl font-semibold text-[#14110e] shadow-sm active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              disabled={pin.length < 4 || pending}
              onClick={() => void submit(pin)}
              className={cn("grid h-14 place-items-center rounded-2xl text-sm font-bold disabled:opacity-40", dark)}
            >
              {pending ? <Loader2 className="size-5 animate-spin" /> : "Go"}
            </button>
          </div>
        </>
      )}

      <p className="mt-8 text-center text-sm text-[#7a7164]">
        Restaurant owner?{" "}
        <Link href={ROUTES.login} className="font-medium text-[#14110e] underline-offset-4 hover:underline">
          Sign in here
        </Link>
      </p>
    </div>
  );
}
