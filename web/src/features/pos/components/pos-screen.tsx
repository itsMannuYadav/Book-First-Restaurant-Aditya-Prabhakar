"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { BookingList } from "@/features/bookings/components/booking-list";
import { CallList, Floor, TableSetup } from "@/features/pos/components/floor";
import { TableView } from "@/features/pos/components/table-view";
import { PracticeLink } from "@/features/pos/components/practice-link";
import { PrinterButton } from "@/features/printing/components/printer-button";
import type { Pos } from "@/features/pos/lib/pos";
import { buildTabs } from "@/features/pos/lib/tabs";
import { t } from "@/lib/i18n/owner";

const NEW_COUNTER = "new";
const NEW_APP = "new-app";

/**
 * The floor: every table with its running total, and one table at a time to
 * take orders and payment. The open table is in the address, so the phone's
 * back button returns to the floor.
 */
export function PosScreen({ pos }: { pos: Pos }) {
  const pathname = usePathname();
  const openId = useSearchParams().get("open");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { restaurant, orders, bills, billsTables } = pos;
  const { tables, counter } = useMemo(
    () => buildTabs({ tables: restaurant.tables, orders, bills, billsTables, now }),
    [restaurant.tables, orders, bills, billsTables, now],
  );
  // The browser's own history, not the router: it needs no answer from the server.
  const open = (id: string) => window.history.pushState(null, "", `${pathname}?open=${encodeURIComponent(id)}`);
  const back = () => window.history.replaceState(null, "", pathname);

  const tab = [...tables, ...counter].find((x) => x.id === openId);
  if (tab || openId === NEW_COUNTER || openId === NEW_APP) {
    return (
      <TableView
        key={openId}
        pos={pos}
        tab={tab ?? null}
        app={openId === NEW_APP}
        freeTables={tables.filter((x) => x.id !== openId)}
        now={now}
        onBack={back}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("Tables")} description={t("Tap a table to take an order or settle its bill.")} />
      <CallList calls={pos.calls} now={now} onDone={pos.finishCall} />
      {pos.bookings && tables.length ? (
        <BookingList
          bookings={pos.bookings}
          restaurant={restaurant}
          tables={restaurant.tables.filter((x) => x.isActive)}
          free={new Set(tables.filter((x) => !x.orders.length).map((x) => x.id))}
          now={now}
          onSeated={open}
        />
      ) : null}
      {!tables.length ? (
        pos.addTables ? (
          <TableSetup onAdd={pos.addTables} />
        ) : (
          <p className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
            {t("No tables yet. Ask the owner to add them.")}
          </p>
        )
      ) : null}
      <Floor
        tables={tables}
        counter={counter}
        currency={restaurant.currency}
        now={now}
        bookings={pos.bookings?.list}
        onOpen={(x) => open(x.id)}
        onCounterOrder={() => open(NEW_COUNTER)}
        onAppOrder={() => open(NEW_APP)}
      />
      {pos.printKot ? (
        <div className="flex flex-wrap gap-2">
          <PrinterButton restaurant={restaurant} />
          {pos.hasBilling ? <PracticeLink /> : null}
        </div>
      ) : null}
    </div>
  );
}
