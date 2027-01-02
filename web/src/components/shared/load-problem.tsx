"use client";

import { useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

/** Something didn't load. Always says so, and always offers a way on. */
export function LoadProblem({
  onRetry,
  detail,
  children,
  className,
}: {
  onRetry: () => unknown;
  /** What went wrong, when it helps the owner or our support. */
  detail?: string | null;
  /** A second way out, such as signing out. */
  children?: React.ReactNode;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    try {
      await onRetry();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div role="alert" className={cn("rounded-2xl border border-border bg-card px-6 py-12 text-center", className)}>
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-tint text-primary">
        <CloudOff className="size-7" aria-hidden />
      </span>
      <h2 className="mt-4 font-heading text-xl font-semibold text-foreground">{t("This page didn’t load")}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
        {t("Your data is safe. Check your internet and try again. We keep trying by ourselves too.")}
      </p>
      {detail ? <p className="mx-auto mt-2 max-w-md text-xs break-words text-muted-foreground">{detail}</p> : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button size="lg" disabled={busy} onClick={() => void retry()}>
          <RefreshCw className={cn("size-4", busy && "animate-spin")} aria-hidden />
          {t("Try again")}
        </Button>
        {children}
      </div>
    </div>
  );
}

const SLOW_MS = 10_000;

function SlowNote({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex flex-wrap items-center gap-3", className)}>
      <p className="min-w-0 flex-1 basis-48 text-sm text-muted-foreground">{t("This is taking longer than usual.")}</p>
      <Button variant="outline" size="lg" onClick={() => window.location.reload()}>
        <RefreshCw className="size-4" aria-hidden />
        {t("Try again")}
      </Button>
    </div>
  );
}

const LOOK_MS = 1_000;
const GREY_MS = 7_000;

/** Says so when any part of a page is still grey after a while, whichever screen it is. */
export function SlowWatch() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let grey = 0;
    const timer = window.setInterval(() => {
      grey = document.querySelector("main [data-slot=skeleton]") ? grey + LOOK_MS : 0;
      setSlow(grey >= GREY_MS);
    }, LOOK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return slow ? <SlowNote className="mb-4 rounded-2xl border border-border bg-card px-5 py-3" /> : null;
}

/** The whole screen while signing in. Never a dead end: a slow start gets a button. */
export function LoadingScreen() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <div className="w-full max-w-md space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        {slow ? <SlowNote className="pt-5" /> : null}
      </div>
    </div>
  );
}
