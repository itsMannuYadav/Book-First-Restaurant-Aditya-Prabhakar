"use client";

import { DEMO_MENU_SLUG } from "@/constants/routes";

import { useEffect, useState } from "react";
import demoMenu from "@/data/demo-menu.json";
import { PublicMenuView } from "@/features/menu-public";
import { loadPlatform, setPlatform } from "@/lib/platform/use-platform";
import { readPublicMenu } from "@/lib/supabase/public-menu";
import type { FirstMenu } from "@/lib/supabase/public-menu-server";
import { requireSupabase } from "@/lib/supabase/require";
import { mapDemoMenuToPublic } from "@/lib/mappers/menu";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getErrorMessage } from "@/lib/supabase/errors";
import { slugify } from "@/lib/utils/string";
import type { DemoMenuJson, PublicMenuData } from "@/types";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicMenuError } from "@/features/menu-public/components/public-menu-error";

const DEMO_SLUG = DEMO_MENU_SLUG;

interface PublicMenuLoaderProps {
  slug: string;
  /** Already read on the server; null when the browser has to try itself. */
  first?: FirstMenu | null;
}

function getDemoMenu(slug: string): PublicMenuData {
  return mapDemoMenuToPublic(demoMenu as DemoMenuJson, slug);
}

export function PublicMenuLoader({ slug, first }: PublicMenuLoaderProps) {
  const normalizedSlug = slugify(slug) || slug;
  const isDemo = normalizedSlug === DEMO_SLUG;
  const [menu, setMenu] = useState<PublicMenuData | null>(() => {
    if (isDemo) return getDemoMenu(DEMO_SLUG);
    // Before the first paint, so a look the team turned off never flashes.
    if (first && typeof window !== "undefined") setPlatform(first.platform);
    return first?.menu ?? null;
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isDemo && !first);

  useEffect(() => {
    if (isDemo) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the link switches to the demo menu
      setMenu(getDemoMenu(DEMO_SLUG));
      setLoading(false);
      setError(null);
      return;
    }

    if (first) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      if (!isSupabaseConfigured()) {
        if (!cancelled) {
          setError("The menu database is not configured in this environment.");
          setLoading(false);
        }
        return;
      }

      try {
        const remote = await readPublicMenu(requireSupabase(), normalizedSlug, loadPlatform());
        if (cancelled) return;

        if (remote) {
          setMenu(remote);
        } else {
          setMenu(null);
          setError(
            "This menu was not found. Check the link, or ask the restaurant to publish it.",
          );
        }
      } catch (err) {
        if (!cancelled) {
          setMenu(null);
          setError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [normalizedSlug, isDemo, first]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[900px] space-y-4 px-5 py-10">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (error || !menu) {
    return <PublicMenuError message={error ?? "Menu not found"} />;
  }

  return <PublicMenuView menu={menu} isDemo={isDemo} />;
}
