"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BUSY_DAY, FREE_PER_MONTH, MESSAGE_COST, type MessageUse } from "@/constants/guest-messages";
import { ROUTES } from "@/constants/routes";
import { adminFetch } from "@/lib/admin/api-client";

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Who sends bills on WhatsApp, and what it costs us. */
export function MessageUsePanel() {
  const [data, setData] = useState<{ on: boolean; owners: MessageUse[] | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    adminFetch<{ on: boolean; owners: MessageUse[] | null }>("/api/admin/whatsapp").then(setData, () => setFailed(true));
  }, []);

  const owners = data?.owners ?? [];
  const sum = (key: "month" | "free" | "bought") => owners.reduce((total, owner) => total + owner[key], 0);
  const empty = failed
    ? "Couldn’t load this. Refresh the page."
    : !data
      ? "Loading…"
      : !data.owners
        ? "Run 20270113000000_guest_whatsapp.sql in Supabase to start."
        : !owners.length
          ? data.on
            ? "Nothing sent this month."
            : "Not switched on yet. The steps are in docs/whatsapp-reminders.md."
          : null;

  return (
    <section className="mt-8" aria-labelledby="message-use">
      <h2 id="message-use" className="text-lg font-semibold text-foreground">WhatsApp bills this month</h2>
      {empty ? (
        <p className="mt-3 rounded-2xl border border-border bg-white px-4 py-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            {sum("month").toLocaleString("en-IN")} sent, costing us about {rupees(sum("month") * MESSAGE_COST)} ({rupees(sum("free") * MESSAGE_COST)} of it free messages). Packs sold: {rupees(sum("bought"))}.
          </p>
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white">
            {owners.map((owner) => {
              const busy = Math.max(owner.today, owner.yesterday) >= BUSY_DAY;
              return (
                <li key={owner.owner_uid}>
                  <Link href={ROUTES.adminOwner(owner.owner_uid)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-foreground/[0.03]">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{owner.name || owner.email || "Deleted account"}</span>
                      <span className="block text-xs text-muted-foreground">
                        Today {owner.today} · yesterday {owner.yesterday} · failed {owner.failed}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      {busy ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950">Very busy</span> : null}
                      {owner.free >= FREE_PER_MONTH ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">Free ones used up</span> : null}
                      <span className="tabular-nums">
                        {owner.free} free + {owner.pack} paid · about {rupees(owner.month * MESSAGE_COST)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
