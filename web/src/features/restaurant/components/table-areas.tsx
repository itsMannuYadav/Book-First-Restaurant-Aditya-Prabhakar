"use client";

import { useState } from "react";
import { MapPin, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExtraHint } from "@/features/plan/components/locked-extra";
import { areasOf, MAX_AREA_EXTRA, setArea } from "@/lib/menu/areas";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { RestaurantTable } from "@/types";

type Draft = { was?: string; name: string; extra: string; tableIds: string[] };

/** "AC hall, 10% more": which tables stand there. Saved with the rest of the form. */
export function TableAreas({ tables, onChange, canAdd }: { /** Comes with "Big kitchen". Areas set up before keep their prices. */ canAdd: boolean; tables: RestaurantTable[]; onChange: (tables: RestaurantTable[]) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const active = tables.filter((table) => table.isActive);
  const areas = areasOf(active);
  if (!canAdd && !areas.length) return null;

  function keep() {
    if (!draft) return;
    const name = draft.name.trim();
    const extra = draft.extra.trim() ? Number(draft.extra) : 0;
    if (!name) return void toast.error(t("Enter a name for this area"));
    if (!(extra >= 0 && extra <= MAX_AREA_EXTRA)) return void toast.error(t("Enter a percentage from 0 to {max}", { max: MAX_AREA_EXTRA }));
    if (!draft.tableIds.length) return void toast.error(t("Choose the tables that stand there"));
    if (areas.some((area) => area.name.toLowerCase() === name.toLowerCase() && area.name !== draft.was)) return void toast.error(t("That area already exists"));
    onChange(setArea(tables, { name, extra, tableIds: draft.tableIds }, draft.was));
    setDraft(null);
  }

  return (
    <div className="space-y-3 border-t border-border pt-5 sm:col-span-2">
      <h3 className="text-sm font-semibold">{t("Areas with their own prices")}</h3>
      <p className="text-sm text-muted-foreground">{t("For an AC hall or a terrace where everything costs a bit more. Guests at those tables see and pay the higher price, rounded to a whole rupee.")}</p>
      {areas.length ? (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {areas.map((area) => (
            <li key={area.name} className="flex items-center gap-2 py-2 pr-2 pl-3">
              <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">
                  {area.name}
                  {area.extra ? ` · +${area.extra}%` : ""}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {active.filter((table) => area.tableIds.includes(table.id)).map((table) => table.label).join(", ")}
                </span>
              </span>
              {canAdd ? <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={t("Change {area}", { area: area.name })}
                onClick={() => setDraft({ was: area.name, name: area.name, extra: area.extra ? String(area.extra) : "", tableIds: area.tableIds })}
              >
                <Pencil aria-hidden />
              </Button> : null}
              <Button type="button" size="icon" variant="ghost" aria-label={t("Remove {area}", { area: area.name })} onClick={() => onChange(setArea(tables, null, area.name))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {draft ? (
        <div className="space-y-4 rounded-xl bg-muted p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="area-name">{t("Name")}</Label>
              <Input id="area-name" className="bg-card" maxLength={40} placeholder={t("e.g. AC hall")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="area-extra">{t("How much more, in %")}</Label>
              <Input id="area-extra" className="bg-card" type="number" inputMode="decimal" min={0} max={MAX_AREA_EXTRA} step="any" placeholder="10" value={draft.extra} onChange={(e) => setDraft({ ...draft, extra: e.target.value })} />
            </div>
          </div>
          <div role="group" aria-label={t("Tables there")} className="flex flex-wrap gap-2">
            {active.map((table) => {
              const on = draft.tableIds.includes(table.id);
              return (
                <button
                  key={table.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDraft({ ...draft, tableIds: on ? draft.tableIds.filter((id) => id !== table.id) : [...draft.tableIds, table.id] })}
                  className={cn(
                    "min-h-10 rounded-full border-2 bg-card px-3.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    on ? "border-brand bg-brand-tint" : "border-border text-muted-foreground",
                  )}
                >
                  {table.label}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Button type="button" onClick={keep}>{draft.was ? t("Done") : t("Add area")}</Button>
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>{t("Cancel")}</Button>
          </div>
        </div>
      ) : !canAdd ? <ExtraHint addOn="kitchen" /> : (
        <Button type="button" variant="outline" disabled={!active.length} onClick={() => setDraft({ name: "", extra: "", tableIds: [] })}>
          <Plus aria-hidden />
          {t("New area")}
        </Button>
      )}
    </div>
  );
}
