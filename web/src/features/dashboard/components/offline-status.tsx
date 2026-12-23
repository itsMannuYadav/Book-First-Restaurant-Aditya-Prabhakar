"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { describeOp, dropOp, flush, openOutbox, retryStuck, useOutbox, waitingOps, watchConnection } from "@/features/pos/lib/sync";
import { linkDevices } from "@/features/pos/lib/links";
import { useNearby } from "@/features/pos/lib/nearby-work";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import type { Op } from "@/features/pos/lib/outbox";
import { checkConnection, isOnline, useOnline } from "@/lib/offline/connection";
import { t } from "@/lib/i18n/owner";

const CHECK_MS = 12_000;
/** With nothing wrong and nothing waiting, one look a minute is plenty. */
const QUIET_CHECKS = 5;

/** The page and its later downloads, kept for opening Tables without internet. */
async function savePageForOffline() {
  // Development files change under the same name.
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const loaded = performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === window.location.origin)
    .map((url) => url.pathname + url.search);
  registration.active?.postMessage({ type: "save-tables", loaded });
}

/**
 * Runs the sending of saved work anywhere in the dashboard, and says plainly
 * when the internet is down, how much is waiting and what the server refused.
 */
export function OfflineStatus() {
  const { user, hasModule } = useAuth();
  const uid = user?.uid;
  const usesTables = hasModule("orders");
  const path = usePathname();
  const onTables = path === ROUTES.tables;
  const online = useOnline();
  const { ops, sending, blocked } = useOutbox();
  const [removing, setRemoving] = useState<Op | null>(null);

  const { restaurant } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;
  const { devices } = useNearby();

  useEffect(() => (uid ? openOutbox(uid) : undefined), [uid]);
  useEffect(() => (uid && usesTables && restaurantId ? linkDevices(restaurantId, uid) : undefined), [uid, usesTables, restaurantId]);
  // A phone that goes dark drops its line, and can't get it back without internet.
  useEffect(() => {
    if (online || !devices || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const hold = () => {
      if (document.hidden) return;
      navigator.wakeLock.request("screen").then(
        (next) => {
          if (stopped) void next.release();
          else lock = next;
        },
        () => {},
      );
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [online, devices]);

  useEffect(() => {
    if (!uid || !usesTables) return;
    const look = async () => {
      if (await checkConnection()) await flush();
    };
    void look();
    const stopWatching = watchConnection(() => void look());
    let quiet = 0;
    const timer = window.setInterval(() => {
      const calm = isOnline() && !waitingOps().length;
      quiet = calm ? quiet + 1 : 0;
      if (calm && (document.hidden || quiet % QUIET_CHECKS)) return;
      void look();
    }, CHECK_MS);
    const onShow = () => {
      if (!document.hidden) void look();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stopWatching();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [uid, usesTables]);

  useEffect(() => {
    if (!onTables || !usesTables || !online) return;
    // After the menu, language and fonts have loaded.
    const timer = window.setTimeout(() => void savePageForOffline().catch(() => {}), 4_000);
    return () => window.clearTimeout(timer);
  }, [onTables, usesTables, online]);

  const stuck = ops.filter((op) => op.stuck);
  const waiting = ops.length - stuck.length;
  if (!usesTables || (online && !ops.length)) return null;

  const count = waiting === 1 ? t("1 thing waiting to be sent") : t("{n} things waiting to be sent", { n: waiting });
  return (
    <div className="mb-5 space-y-3">
      {!online || waiting ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
          {online ? <RefreshCw className="mt-0.5 size-5 shrink-0" aria-hidden /> : <CloudOff className="mt-0.5 size-5 shrink-0" aria-hidden />}
          <div className="min-w-0">
            <p className="font-semibold">
              {!online ? t("No internet") : blocked ? t("Not sent yet") : sending ? t("Sending…") : count}
              {!online && waiting ? ` · ${count}` : null}
            </p>
            {blocked && online ? <p className="text-sm">{blocked}</p> : null}
            {!online ? (
              <p className="text-sm">
                {devices && (onTables || path === ROUTES.orders) ? (
                  <>
                    {devices === 1 ? t("Connected to 1 other device here over the Wi-Fi.") : t("Connected to {n} other devices here over the Wi-Fi.", { n: devices })}{" "}
                    {t("You see each other’s orders and bills. Keep the screens on and this page open. Orders from guests’ phones don’t show until the internet is back.")}
                  </>
                ) : onTables ? (
                  t("Keep taking orders and payments: they are saved on this device and sent when you’re back. Orders from guests’ phones and other devices don’t show until then.")
                ) : (
                  <>
                    {t("This page needs a connection. Orders and payments still work under Tables.")}{" "}
                    <Link href={ROUTES.tables} className="font-semibold underline underline-offset-2">
                      {t("Open Tables")}
                    </Link>
                  </>
                )}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {stuck.length ? (
        <section aria-label={t("Not saved on the server")} className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
            <p className="min-w-0 flex-1 font-semibold">{t("Not saved on the server")}</p>
            <Button size="sm" variant="outline" disabled={!online || sending} onClick={() => void retryStuck()}>
              {t("Try again")}
            </Button>
          </div>
          <ul className="mt-2 divide-y divide-destructive/15">
            {stuck.map((op) => (
              <li key={op.seq} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{describeOp(op)}</span>
                  <span className="block text-sm text-muted-foreground">{op.stuck}</span>
                </span>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoving(op)}>
                  {t("Remove")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("Remove this?")}
        description={t("It exists only on this device and won’t be in your reports. Write it down first if money changed hands.")}
        confirmLabel={t("Remove")}
        cancelLabel={t("Keep it")}
        destructive
        onConfirm={async () => {
          if (removing) await dropOp(removing);
          setRemoving(null);
        }}
      />
    </div>
  );
}
