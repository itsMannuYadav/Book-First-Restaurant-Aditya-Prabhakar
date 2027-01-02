"use client";

import { useEffect } from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { reloadForNewFiles } from "@/lib/stale-files";

/** Guests see this too, so it stays short and always offers a way on. */
export default function AppError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
    reloadForNewFiles(error);
  }, [error]);
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-12 text-center">
      <div className="max-w-md">
        <BrandLogo className="mx-auto h-11" />
        <h1 className="mt-8 font-heading text-3xl font-semibold">This page didn’t load</h1>
        <p className="mt-3 text-muted-foreground">Please try again. If you are at a restaurant, the staff can also help you.</p>
        <Button size="lg" className="mt-6" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </main>
  );
}
