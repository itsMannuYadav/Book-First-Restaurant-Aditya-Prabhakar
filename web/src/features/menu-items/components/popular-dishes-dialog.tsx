"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATALOG_CATEGORIES, type CatalogDish } from "@/data/dish-catalog";
import {
  dishesInCategory,
  foldSpelling,
  matchCatalogCategory,
  regionFromAddress,
} from "@/lib/menu/catalog-search";
import { createCategory } from "@/lib/supabase/categories";
import { createMenuItem } from "@/lib/supabase/menu-items";
import { getErrorMessage } from "@/lib/supabase/errors";
import { newChoiceId } from "@/lib/menu/choices";
import { catalogPhoto, shownPhoto } from "@/lib/menu/dish-photos";
import { usePlatform } from "@/lib/platform/use-platform";
import type { Category, MenuItemRecord, Restaurant } from "@/types";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

/** Prices typed for one picked dish: one per portion, or a single one. */
type Picked = Record<string, string[]>;

function DietMark({ dish }: { dish: CatalogDish }) {
  const veg = dish.tags.includes("veg");
  return (
    <span
      className={cn(
        "inline-grid size-3.5 shrink-0 place-items-center rounded-[2px] border-[1.5px]",
        veg ? "border-green-700" : "border-red-700",
      )}
      aria-label={veg ? t("Veg") : t("Non-veg")}
    >
      <span className={cn("size-1.5 rounded-full", veg ? "bg-green-700" : "bg-red-700")} />
    </span>
  );
}

/**
 * Pick several common dishes from the built-in catalogue and add them in
 * one go: name, description, veg mark and portions come filled in; the
 * owner only types prices.
 */
export function PopularDishesDialog({
  open,
  onOpenChange,
  restaurant,
  categories,
  items,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurant: Restaurant;
  categories: Category[];
  items: MenuItemRecord[];
  onAdded: () => Promise<void>;
}) {
  const platform = usePlatform();
  const region = regionFromAddress(restaurant.address);

  // The owner's own sections, keyed by the catalogue section they match.
  const ownerByCatalog = useMemo(() => {
    const map = new Map<string, Category>();
    for (const category of categories) {
      const match = matchCatalogCategory(category.name);
      if (match && !map.has(match.id)) map.set(match.id, category);
    }
    return map;
  }, [categories]);

  // Sections the owner already has come first.
  const sections = useMemo(
    () => [
      ...CATALOG_CATEGORIES.filter((c) => ownerByCatalog.has(c.id)),
      ...CATALOG_CATEGORIES.filter((c) => !ownerByCatalog.has(c.id)),
    ],
    [ownerByCatalog],
  );

  const [sectionId, setSectionId] = useState(sections[0]?.id ?? "starters");
  const [picked, setPicked] = useState<Picked>({});
  const [saving, setSaving] = useState(false);

  const existing = useMemo(
    () => new Set(items.map((item) => foldSpelling(item.name))),
    [items],
  );
  const dishes = useMemo(
    () => dishesInCategory(sectionId, region).filter((d) => !existing.has(foldSpelling(d.name))),
    [sectionId, region, existing],
  );
  const dishById = useMemo(() => {
    const map = new Map<string, CatalogDish>();
    for (const section of CATALOG_CATEGORIES) {
      for (const dish of dishesInCategory(section.id)) map.set(dish.id, dish);
    }
    return map;
  }, []);

  const pickedIds = Object.keys(picked);
  const missingPrice = pickedIds.some((id) =>
    picked[id].some((price) => !(Number(price) > 0)),
  );

  function toggle(dish: CatalogDish) {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[dish.id]) delete next[dish.id];
      else next[dish.id] = dish.portions.length ? dish.portions.map(() => "") : [""];
      return next;
    });
  }

  function setPrice(dishId: string, index: number, value: string) {
    setPicked((prev) => ({
      ...prev,
      [dishId]: prev[dishId].map((p, i) => (i === index ? value : p)),
    }));
  }

  function reset() {
    setPicked({});
    setSaving(false);
  }

  async function addAll() {
    if (!pickedIds.length || missingPrice) return;
    setSaving(true);
    try {
      // Make any section that doesn't exist yet, once.
      const categoryFor = new Map(
        [...ownerByCatalog.entries()].map(([id, category]) => [id, category.id]),
      );
      let nextCategoryOrder = categories.length;
      let nextItemOrder = items.length;
      for (const id of pickedIds) {
        const dish = dishById.get(id);
        if (!dish) continue;
        let categoryId = categoryFor.get(dish.categoryId);
        if (!categoryId) {
          const section = CATALOG_CATEGORIES.find((c) => c.id === dish.categoryId)!;
          const created = await createCategory(
            restaurant.id,
            {
              name: t(section.name),
              icon: section.icon,
              description: t(section.description),
              isVisible: true,
            },
            nextCategoryOrder++,
          );
          categoryId = created.id;
          categoryFor.set(dish.categoryId, categoryId);
        }
        const prices = picked[id].map(Number);
        const variants = dish.portions.map((name, i) => ({
          id: newChoiceId(),
          name,
          price: prices[i],
        }));
        await createMenuItem(
          restaurant.id,
          {
            categoryId,
            name: dish.name,
            description: dish.description,
            price: variants.length ? Math.min(...prices) : prices[0],
            badge: "",
            tags: dish.tags,
            isAvailable: true,
            imageUrl: catalogPhoto(dish.id, platform),
            variants,
            addons: [],
            videoUrl: "",
          },
          nextItemOrder++,
        );
      }
      toast.success(
        pickedIds.length === 1
          ? t("1 dish added")
          : t("{n} dishes added", { n: pickedIds.length }),
      );
      reset();
      onOpenChange(false);
      await onAdded();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setSaving(false);
      // Some dishes may already be in; show them.
      await onAdded();
    }
  }

  const targetSection = CATALOG_CATEGORIES.find((c) => c.id === sectionId);
  const ownerSection = ownerByCatalog.get(sectionId);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (saving) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="border-b border-border p-4 sm:p-5">
          <DialogTitle>{t("Add popular dishes")}</DialogTitle>
          <DialogDescription>
            {t("Tick the dishes you serve and type your prices. Names, photos, descriptions and veg marks are filled in for you.")}
          </DialogDescription>
          <div
            className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-5 sm:px-5"
            role="tablist"
            aria-label={t("Sections")}
          >
            {sections.map((section) => {
              const count = Object.keys(picked).filter(
                (id) => dishById.get(id)?.categoryId === section.id,
              ).length;
              return (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={section.id === sectionId}
                  onClick={() => setSectionId(section.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors pointer-coarse:py-2",
                    section.id === sectionId
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-white text-foreground hover:border-foreground/30",
                  )}
                >
                  <span aria-hidden>{section.icon}</span>
                  {t(section.name)}
                  {count ? (
                    <span className="rounded-full bg-brand px-1.5 text-[11px] font-bold text-foreground">
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
          {targetSection ? (
            <p className="px-2 pb-2 text-xs text-muted-foreground">
              {ownerSection
                ? t("Adds to your “{name}” section.", { name: ownerSection.name })
                : t("Creates a “{name}” section for these.", { name: t(targetSection.name) })}
            </p>
          ) : null}
          {dishes.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              {t("You already have every dish from this section.")}
            </p>
          ) : (
            <ul className="space-y-1">
              {dishes.map((dish) => {
                const prices = picked[dish.id];
                const on = Boolean(prices);
                return (
                  <li
                    key={dish.id}
                    className={cn(
                      "rounded-xl border transition-colors",
                      on ? "border-foreground/20 bg-muted" : "border-transparent",
                    )}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(dish)}
                      className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-foreground/[0.03]"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
                          on ? "border-primary bg-primary text-white" : "border-foreground/25 bg-white",
                        )}
                        aria-hidden
                      >
                        {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                      </span>
                      {catalogPhoto(dish.id, platform) ? (
                        // eslint-disable-next-line @next/next/no-img-element -- small static photo, lazy
                        <img
                          src={shownPhoto(catalogPhoto(dish.id, platform), platform)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="size-12 shrink-0 rounded-lg bg-muted object-cover"
                        />
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <DietMark dish={dish} />
                          {dish.name}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {dish.description}
                          {dish.portions.length ? ` · ${dish.portions.join(" / ")}` : ""}
                        </span>
                      </span>
                    </button>
                    {on ? (
                      <div className="flex flex-wrap gap-2 px-2.5 pb-3 pl-10">
                        {(dish.portions.length ? dish.portions : [t("Price")]).map((label, i) => (
                          <label key={label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="min-w-0">{label}</span>
                            <span className="relative">
                              <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-sm text-muted-foreground">
                                {restaurant.currency}
                              </span>
                              <Input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={prices[i] ?? ""}
                                onChange={(e) => setPrice(dish.id, i, e.target.value)}
                                placeholder={
                                  !dish.portions.length && dish.examplePrice
                                    ? String(dish.examplePrice)
                                    : ""
                                }
                                aria-label={`${dish.name}: ${label}`}
                                className="h-9 w-24 bg-white pl-6"
                              />
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="m-0 flex-row items-center justify-between gap-3 border-t border-border p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">
            {pickedIds.length === 0
              ? t("Nothing picked yet")
              : missingPrice
                ? t("Add a price for each picked dish")
                : t("{n} picked", { n: pickedIds.length })}
          </p>
          <button
            type="button"
            disabled={!pickedIds.length || missingPrice || saving}
            onClick={() => void addAll()}
            className={cn(
              buttonVariants({ size: "lg" }),
              "bg-primary text-primary-foreground hover:bg-primary-strong pointer-coarse:h-11",
            )}
          >
            {saving
              ? t("Adding…")
              : pickedIds.length > 1
                ? t("Add {n} dishes", { n: pickedIds.length })
                : t("Add dish")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
