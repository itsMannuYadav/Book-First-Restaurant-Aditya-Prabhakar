"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ROUTES } from "@/constants/routes";
import { clearSessionCookie } from "@/lib/supabase/session";
import { getErrorMessage } from "@/lib/supabase/errors";
import { LoadingScreen, LoadProblem } from "@/components/shared/load-problem";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n/owner";

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, profile, profileFailed, recovering, recovered, loading, isAdmin, signOut, refreshProfile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      // A leftover hint cookie would make `proxy.ts` bounce /login straight back
      // here, leaving a blank page. Clear it first.
      void clearSessionCookie().finally(() => router.replace(ROUTES.login));
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!loading && user && isAdmin) {
      router.replace(ROUTES.admin);
    }
  }, [loading, user, isAdmin, router]);

  // Also while on the way to another page: never an empty screen.
  if (loading || !user || isAdmin) return <LoadingScreen />;

  const leave = () =>
    void signOut()
      .then(() => router.replace(user.staff ? ROUTES.staffLogin : ROUTES.login))
      .catch((err) => toast.error(getErrorMessage(err)));
  const signOutButton = (
    <Button variant="outline" size="lg" onClick={leave}>
      {t("Sign out")}
    </Button>
  );

  if (recovering) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h1 className="font-heading text-2xl font-semibold text-foreground">{t("Choose a new password")}</h1>
          <NewPasswordForm onDone={recovered} className="mt-5" />
        </div>
      </div>
    );
  }

  if (user.staff && !profile && !profileFailed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="mb-6 font-heading text-xl font-semibold">{t("This staff login has been removed.")}</h1>
          {signOutButton}
        </div>
      </div>
    );
  }

  // Without the profile every paid extra would look switched off.
  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-6">
        <LoadProblem onRetry={refreshProfile} className="w-full max-w-md">
          {signOutButton}
        </LoadProblem>
      </div>
    );
  }

  if (profile.accountStatus === "suspended") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
          <h1 className="font-heading text-2xl font-bold text-foreground">
            Account suspended
          </h1>
          <p className="mt-3 mb-6 text-sm text-muted-foreground">
            {profile.suspendReason?.trim() ||
              "Your owner account has been temporarily suspended. Contact the My Menu team for help."}
          </p>
          {signOutButton}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
