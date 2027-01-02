"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LoadProblem, SlowWatch } from "@/components/shared/load-problem";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { chosenBranch } from "@/features/restaurant/lib/branch";
import { useRetry } from "@/lib/hooks/use-retry";
import { loadWithCopy } from "@/lib/offline/cached";
import { ensureWorkspace } from "@/lib/supabase/auth";
import { getErrorMessage } from "@/lib/supabase/errors";
import { getRestaurantById, listRestaurantsByOwnerId, normalizeRestaurantSlug } from "@/lib/supabase/restaurants";
import type { Restaurant } from "@/types";

const NONE: Restaurant[] = [];

type RestaurantContextValue = {
  /** Every branch of this owner, first one first. For staff only their own. */
  branches: Restaurant[];
  /** The branch picked on this device. */
  chosen: string | null;
  loading: boolean;
  /** Why there is nothing to show. A failed reload keeps what is on screen. */
  error: string | null;
  refresh: () => Promise<void>;
  patch: (id: string, change: Partial<Restaurant>) => void;
};

export const RestaurantContext = createContext<RestaurantContextValue | null>(null);

async function ownerRestaurants(uid: string): Promise<Restaurant[]> {
  let found = await listRestaurantsByOwnerId(uid);
  // The server sets up a new account, and frees one that still waits for the
  // approval we used to ask for.
  if (!found.length) {
    await ensureWorkspace(uid);
    found = await listRestaurantsByOwnerId(uid);
    if (!found.length) throw new Error("Something went wrong. Please try again.");
  } else if (found.some((place) => place.approvalStatus === "pending")) {
    const freed = await ensureWorkspace(uid).then(() => listRestaurantsByOwnerId(uid)).catch(() => null);
    if (freed?.length) found = freed;
  }
  return Promise.all(found.map(normalizeRestaurantSlug));
}

/** Loads the restaurant once for the whole dashboard, and keeps trying until it has it. */
export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, staff } = useAuth();
  const pathname = usePathname();
  const uid = user && !isAdmin ? user.uid : null;
  const isStaffLogin = user?.staff === true;
  const staffPlace = staff?.restaurantId ?? null;
  const [loaded, setLoaded] = useState<{ uid: string; branches: Restaurant[]; chosen: string | null } | null>(null);
  const [failed, setFailed] = useState<{ uid: string; error: string } | null>(null);
  const shownFor = useRef<string | null>(null);
  const current = useRef(uid);
  /** Only the newest load may speak, so a slow one never undoes a save. */
  const round = useRef(0);

  const refresh = useCallback(async () => {
    if (!uid) return;
    const mine = ++round.current;
    const load = async (): Promise<Restaurant[]> => {
      if (!isStaffLogin) return ownerRestaurants(uid);
      // Staff work at their owner's restaurant and never create one.
      const own = staffPlace ? await getRestaurantById(staffPlace) : null;
      return own ? [own] : [];
    };
    const show = (branches: Restaurant[]) => {
      const chosen = chosenBranch(uid);
      // The same answer again keeps the same objects, so open screens don't reload.
      setLoaded((now) => {
        if (now?.uid !== uid) return { uid, branches, chosen };
        const next = branches.map((branch) => now.branches.find((old) => old.id === branch.id && JSON.stringify(old) === JSON.stringify(branch)) ?? branch);
        const same = now.chosen === chosen && next.length === now.branches.length && next.every((branch, i) => branch === now.branches[i]);
        return same ? now : { uid, branches: next, chosen };
      });
      setFailed(null);
      shownFor.current = uid;
    };
    try {
      // Only the first load may show this device's copy: after a save it is old.
      await loadWithCopy(`restaurants:${uid}`, load, show, {
        freshOnly: shownFor.current === uid,
        stale: () => current.current !== uid || (shownFor.current === uid && round.current !== mine),
      });
    } catch (err) {
      if (shownFor.current !== uid && current.current === uid && round.current === mine) setFailed({ uid, error: getErrorMessage(err) });
    }
  }, [uid, isStaffLogin, staffPlace]);

  // Again on every page, quietly: another device may have changed something.
  useEffect(() => {
    current.current = uid;
    void refresh();
  }, [refresh, uid, pathname]);

  const patch = useCallback((id: string, change: Partial<Restaurant>) => {
    setLoaded((now) => now && { ...now, branches: now.branches.map((branch) => (branch.id === id ? { ...branch, ...change } : branch)) });
  }, []);

  const mine = loaded !== null && loaded.uid === uid ? loaded : null;
  const error = !mine && failed !== null && failed.uid === uid ? failed.error : null;
  useRetry(error !== null, refresh);

  const value = useMemo<RestaurantContextValue>(
    () => ({
      branches: mine?.branches ?? NONE,
      chosen: mine?.chosen ?? null,
      loading: uid !== null && !mine && !error,
      error,
      refresh,
      patch,
    }),
    [mine, uid, error, refresh, patch],
  );
  return <RestaurantContext value={value}>{children}</RestaurantContext>;
}

/** These work without the restaurant: paying and signing out must always be possible. */
const WITHOUT = new Set<string>([ROUTES.plan, ROUTES.settings]);

/** One clear message with a button, instead of a page that stays grey. */
export function RestaurantGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const context = useContext(RestaurantContext);
  if (!context || context.error === null || WITHOUT.has(pathname)) {
    return (
      <>
        <SlowWatch key={pathname} />
        {children}
      </>
    );
  }
  return <LoadProblem onRetry={context.refresh} detail={context.error} />;
}
