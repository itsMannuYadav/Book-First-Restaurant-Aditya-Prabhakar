"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MAX_STATIONS, type Station } from "@/features/orders/lib/kitchen";
import { listCategories } from "@/lib/supabase/categories";
import { getErrorMessage } from "@/lib/supabase/errors";
import { saveStations } from "@/lib/supabase/stations";
import { t } from "@/lib/i18n/owner";
import type { Category } from "@/types";

/** Name the parts of the kitchen, then say which one cooks each category. */
export function StationsDialog({
  restaurantId,
  stations: saved,
  onClose,
  onSaved,
}: {
  restaurantId: string;
  stations: Station[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [stations, setStations] = useState(saved);
  const [name, setName] = useState("");
  const [categories, setCategories] = useState<Category[]>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    listCategories(restaurantId)
      .then((list) => !stale && setCategories(list))
      .catch((err) => toast.error(getErrorMessage(err)));
    return () => {
      stale = true;
    };
  }, [restaurantId]);

  const typed = name.trim();
  const twin = stations.some((s) => s.name.toLowerCase() === typed.toLowerCase());
  const canAdd = Boolean(typed) && !twin && stations.length < MAX_STATIONS;
  function add() {
    if (!canAdd) return;
    setStations([...stations, { id: crypto.randomUUID().slice(0, 8), name: typed, categoryIds: [] }]);
    setName("");
  }
  const assign = (categoryId: string, stationId: string) =>
    setStations(
      stations.map((s) => {
        const others = s.categoryIds.filter((id) => id !== categoryId);
        return { ...s, categoryIds: s.id === stationId ? [...others, categoryId] : others };
      }),
    );

  async function save() {
    setBusy(true);
    try {
      await saveStations(restaurantId, stations);
      toast.success(t("Saved"));
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Kitchen stations")}</DialogTitle>
          <DialogDescription>{t("Each station sees only its own dishes, and gets its own ticket. Add a station, then choose what it cooks.")}</DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t("Station, e.g. Tandoor")} aria-label={t("Station name")} />
          <Button type="submit" variant="outline" disabled={!canAdd}>
            <Plus aria-hidden />
            {t("Add")}
          </Button>
        </form>
        {stations.length ? (
          <ul className="flex flex-wrap gap-2">
            {stations.map((station) => (
              <li key={station.id} className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pr-1 pl-3 text-sm font-medium">
                {station.name}
                <button
                  type="button"
                  className="grid size-8 place-items-center rounded-full outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/40"
                  aria-label={t("Remove {name}", { name: station.name })}
                  onClick={() => setStations(stations.filter((s) => s.id !== station.id))}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {stations.length && categories ? (
          <ul className="divide-y divide-border">
            {categories.map((category) => (
              <li key={category.id} className="flex items-center justify-between gap-3 py-2">
                <label htmlFor={`station-${category.id}`} className="min-w-0 break-words">
                  {category.name}
                </label>
                <select
                  id={`station-${category.id}`}
                  className="h-10 w-44 shrink-0 rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  value={stations.find((s) => s.categoryIds.includes(category.id))?.id ?? ""}
                  onChange={(e) => assign(category.id, e.target.value)}
                >
                  <option value="">{t("Everything else")}</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        ) : null}
        <Button size="lg" disabled={busy || Boolean(typed)} onClick={() => void save()}>
          {busy ? t("Saving…") : t("Save")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
