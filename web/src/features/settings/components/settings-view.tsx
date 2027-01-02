"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  Languages,
  LogOut,
  ShoppingBasket,
  Store,
  UserRound,
  UtensilsCrossed,
} from "lucide-react";
import { keepsUnsentWork } from "@/features/pos/lib/sync";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { AppSelect } from "@/components/ui/app-select";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useOwnerLanguage } from "@/features/dashboard/components/owner-language";
import { BranchesSection } from "@/features/branches/components/branches-section";
import { ExtraHint } from "@/features/plan/components/locked-extra";
import { OnlinePayments } from "@/features/payments/components/online-payments";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { changeOwnerPassword } from "@/lib/supabase/auth";
import { getErrorMessage } from "@/lib/supabase/errors";
import {
  MENU_LANGUAGES,
  MENU_LANGUAGE_CODES,
  isMenuLanguage,
} from "@/lib/i18n/languages";
import { ADD_ONS, ADD_ON_KEYS, addOnPhase, daysLeft, type AddOnPhase } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

function Section({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id?: string;
  icon: typeof UserRound;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="min-w-0 text-sm font-medium break-words text-foreground sm:text-right">
        {children}
      </span>
    </div>
  );
}

function providerLabel(provider: string | null): string {
  if (provider === "google") return t("Google");
  if (provider === "email" || !provider) return t("Email and password");
  return provider;
}

function PasswordForm() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function reset() {
    setOpen(false);
    setPassword("");
    setConfirm("");
    setError(null);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 6) {
      setError(t("Password must be at least 6 characters"));
      return;
    }
    if (password !== confirm) {
      setError(t("The two passwords don’t match."));
      return;
    }
    setPending(true);
    try {
      await changeOwnerPassword(password);
      toast.success(t("Password changed"));
      reset();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "mt-3 gap-2 border-border pointer-coarse:h-11",
        )}
      >
        <KeyRound className="size-4" aria-hidden />
        {t("Change password")}
      </button>
    );
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="mt-3 space-y-3 rounded-xl bg-muted p-4">
      <div className="space-y-1.5">
        <Label htmlFor="new-password">{t("New password")}</Label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 bg-white"
          aria-invalid={error ? true : undefined}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm-password">{t("Type it again")}</Label>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="h-10 bg-white"
          aria-invalid={error ? true : undefined}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className={cn(
            buttonVariants(),
            "bg-primary text-primary-foreground hover:bg-primary-strong pointer-coarse:h-11",
          )}
        >
          {pending ? t("Saving…") : t("Save password")}
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={pending}
          className={cn(buttonVariants({ variant: "ghost" }), "pointer-coarse:h-11")}
        >
          {t("Cancel")}
        </button>
      </div>
    </form>
  );
}

const PHASE_STYLE: Record<AddOnPhase, string> = {
  off: "bg-foreground/6 text-muted-foreground",
  expired: "bg-amber-100 text-amber-800",
  trial: "bg-sky-100 text-sky-800",
  paid: "bg-emerald-100 text-emerald-800",
  manual: "bg-emerald-100 text-emerald-800",
};

function phaseText(phase: AddOnPhase, trialEndsAt?: string | null): string {
  switch (phase) {
    case "trial":
      return t("Trial · {n} days left", { n: daysLeft(trialEndsAt) });
    case "paid":
    case "manual":
      return t("Active");
    case "expired":
      return t("Ended");
    default:
      return t("Not added");
  }
}

export function SettingsView() {
  const router = useRouter();
  const { user, profile, signOut, hasModule } = useAuth();
  const { lang, setLang } = useOwnerLanguage();
  const { restaurant, loading } = useOwnerRestaurant();
  const [confirmOut, setConfirmOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isEmailAccount = !user?.provider || user.provider === "email";
  const menuUrl =
    restaurant && typeof window !== "undefined"
      ? `${window.location.origin}${ROUTES.publicMenu(restaurant.slug)}`
      : "";

  async function handleSignOut() {
    if (keepsUnsentWork()) return;
    setSigningOut(true);
    try {
      await signOut();
      router.replace(ROUTES.login);
    } catch (err) {
      toast.error(getErrorMessage(err));
      setSigningOut(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={t("Settings")}
        description={t("Your account, language, plan and menu link in one place.")}
      />

      <div className="mt-6 space-y-4 sm:mt-8">
        <Section icon={UserRound} title={t("Account")}>
          <div className="divide-y divide-border">
            {user?.displayName ? <Row label={t("Name")}>{user.displayName}</Row> : null}
            <Row label={t("Email")}>{user?.email ?? "—"}</Row>
            <Row label={t("Signs in with")}>{providerLabel(user?.provider ?? null)}</Row>
          </div>
          {isEmailAccount ? (
            <PasswordForm />
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {t("Your password is managed by Google.")}
            </p>
          )}
        </Section>

        <Section
          icon={Languages}
          title={t("Dashboard language")}
          description={t("Only changes the dashboard. Guests choose their own menu language.")}
        >
          <AppSelect
            aria-label={t("Dashboard language")}
            value={lang}
            onValueChange={(next) => {
              if (isMenuLanguage(next)) setLang(next);
            }}
            options={MENU_LANGUAGE_CODES.map((code) => ({
              value: code,
              lang: code,
              label: MENU_LANGUAGES[code].native,
            }))}
            className="w-full sm:w-64"
          />
        </Section>

        {hasModule("menu") ? (
          <Section
            icon={UtensilsCrossed}
            title={t("Your menu link")}
            description={t("The page guests open when they scan your QR code.")}
          >
            {loading || !restaurant ? (
              <Skeleton className="h-10 w-full" />
            ) : (
              <>
                <p className="truncate rounded-lg bg-muted px-3 py-2.5 font-mono text-sm text-foreground">
                  {menuUrl}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(menuUrl);
                        toast.success(t("Link copied"));
                      } catch {
                        toast.error(t("Couldn’t copy. Select the link and copy it."));
                      }
                    }}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "gap-2 border-border pointer-coarse:h-11",
                    )}
                  >
                    <Copy className="size-4" aria-hidden />
                    {t("Copy link")}
                  </button>
                  <a
                    href={ROUTES.publicMenu(restaurant.slug)}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "gap-2 border-border pointer-coarse:h-11",
                    )}
                  >
                    <ExternalLink className="size-4" aria-hidden />
                    {t("Open menu")}
                  </a>
                </div>
              </>
            )}
          </Section>
        ) : null}

        <Section
          id="branches"
          icon={Store}
          title={t("Branches")}
          description={t("Another outlet? Each branch has its own tables, staff, stock and bills, and can share one menu.")}
        >
          <BranchesSection />
        </Section>

        {hasModule("billing") && !hasModule("online") ? <ExtraHint addOn="online" /> : null}
        {hasModule("online") && restaurant ? (
          <Section
            id="online-payments"
            icon={CreditCard}
            title={t("Online payments")}
            description={t("Guests pay their bill on the phone with UPI or card. The bill is marked as paid by itself.")}
          >
            <OnlinePayments key={restaurant.id} restaurantId={restaurant.id} />
          </Section>
        ) : null}

        <Section icon={ShoppingBasket} title={t("Plan & add-ons")}>
          <div className="divide-y divide-border">
            <Row label={t("Digital menu")}>
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", PHASE_STYLE.paid)}>
                {t("Free")}
              </span>
            </Row>
            {/* What they have or had. The Plan page has the rest. */}
            {ADD_ON_KEYS.map((key) => {
              const state = profile?.addOns?.[key];
              const saved = addOnPhase(state);
              const phase = saved === "off" && hasModule(key) ? "manual" : saved;
              if (phase === "off") return null;
              return (
                <Row key={key} label={t(ADD_ONS[key].name)}>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      PHASE_STYLE[phase],
                    )}
                  >
                    {phaseText(phase, state?.trialEndsAt)}
                  </span>
                </Row>
              );
            })}
          </div>
          <Link
            href={ROUTES.plan}
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-foreground underline-offset-4 hover:underline"
          >
            {t("Manage plan")}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </Section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4">
          <p className="text-sm text-muted-foreground">
            {t("Signed in as")} <span className="font-medium text-foreground">{user?.email}</span>
          </p>
          <button
            type="button"
            onClick={() => setConfirmOut(true)}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive pointer-coarse:h-11",
            )}
          >
            <LogOut className="size-4" aria-hidden />
            {t("Sign out")}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOut}
        onOpenChange={setConfirmOut}
        title={t("Sign out?")}
        description={t("You’ll need your email and password, or Google, to sign back in.")}
        confirmLabel={t("Sign out")}
        cancelLabel={t("Cancel")}
        busy={signingOut}
        onConfirm={handleSignOut}
      />
    </div>
  );
}
