"use client";

import { useEffect, useRef, useState } from "react";
import { ConciergeBell, GlassWater, Hand, ReceiptText } from "lucide-react";
import { AppSelect } from "@/components/ui/app-select";
import type { Translate, UiStringKey } from "@/lib/i18n/ui-strings";
import { cn } from "@/lib/utils";
import type { RestaurantPublicProfile, ServiceCallKind } from "@/types";

const KINDS: Array<{ kind: ServiceCallKind; label: UiStringKey; icon: typeof Hand }> = [
  { kind: "waiter", label: "callWaiter", icon: Hand },
  { kind: "water", label: "callWater", icon: GlassWater },
  { kind: "bill", label: "callBill", icon: ReceiptText },
];

/** Call someone over without waving. Rings on the staff's phones. */
export function CallStaff({
  restaurant,
  raised,
  isDemo,
  t,
}: {
  restaurant: RestaurantPublicProfile;
  /** Sit above the order bar when it is showing. */
  raised: boolean;
  isDemo: boolean;
  t: Translate;
}) {
  const tables = restaurant.tables ?? [];
  const [open, setOpen] = useState(false);
  const [tableId, setTableId] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), 5000);
    return () => window.clearTimeout(timer);
  }, [note]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Element;
      // The table list opens outside this box.
      if (!box.current?.contains(target) && !target.closest("[role=listbox]")) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!tables.length) return null;
  const table = tables.find((x) => x.id === tableId);

  function toggle() {
    // A table's own QR code already says where the guest sits.
    const linked = new URLSearchParams(window.location.search).get("table");
    if (!tableId && tables.some((x) => x.id === linked)) setTableId(linked!);
    setNote(null);
    setOpen(!open);
  }

  async function call(kind: ServiceCallKind) {
    if (!table) return;
    setBusy(true);
    try {
      if (!isDemo) {
        const res = await fetch("/api/calls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restaurantId: restaurant.id, tableId: table.id, kind }),
        });
        if (!res.ok) throw new Error();
      }
      setNote(isDemo ? t("callDemo") : t("callSent", { table: table.label }));
      setOpen(false);
    } catch {
      setNote(t("callFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={box} className={cn("fixed left-4 z-40 transition-[bottom] duration-300 sm:left-6", raised ? "bottom-[6.25rem]" : "bottom-5")}>
      {note ? (
        <p role="status" className="absolute bottom-14 left-0 w-60 rounded-2xl bg-[var(--menu-surface)] px-4 py-2.5 text-sm text-[var(--menu-text)] shadow-lg">
          {note}
        </p>
      ) : null}
      {open ? (
        <div
          role="group"
          aria-label={t("callStaff")}
          className="absolute bottom-14 left-0 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border border-[var(--menu-border)] bg-[var(--menu-surface)] p-4 text-[var(--menu-text)] shadow-[0_18px_44px_rgba(0,0,0,0.4)]"
        >
          <p className="font-semibold">{t("callAsk")}</p>
          <AppSelect
            tone="menu"
            value={tableId}
            onValueChange={setTableId}
            placeholder={t("tableSelect")}
            aria-label={t("tableLabel")}
            className="w-full"
            options={tables.map((x) => ({ value: x.id, label: x.label }))}
          />
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map(({ kind, label, icon: Icon }) => (
              <button
                key={kind}
                type="button"
                disabled={!table || busy}
                onClick={() => void call(kind)}
                className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--menu-border)] px-1 text-sm font-semibold outline-none hover:border-current focus-visible:outline-2 focus-visible:outline-current disabled:opacity-45"
              >
                <Icon className="size-5" aria-hidden />
                {t(label)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={t("callStaff")}
        className="flex h-12 min-w-12 items-center justify-center gap-2 rounded-full border border-[var(--menu-border)] bg-[var(--menu-surface)] px-3.5 text-[0.9rem] font-semibold text-[var(--menu-text)] shadow-[0_10px_28px_rgba(0,0,0,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        <ConciergeBell className="size-5" aria-hidden />
        <span className="sr-only sm:not-sr-only">{t("callStaff")}</span>
      </button>
    </div>
  );
}
