"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FoldMark } from "@/components/shared/form-section";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { listCategories } from "@/lib/supabase/categories";
import {
  createMenuItem,
  deleteMenuItem,
  deleteMenuItems,
  listMenuItems,
  setMenuItemAvailability,
  setMenuItemPrice,
  updateMenuItem,
} from "@/lib/supabase/menu-items";
import { getErrorMessage } from "@/lib/supabase/errors";
import { isSampleDish } from "@/lib/supabase/seed-menu";
import { menuItemSchema, type MenuItemInput } from "@/lib/validators/forms";
import { MAX_ADDONS, MAX_VARIANTS } from "@/lib/menu/choices";
import { ChoiceListEditor } from "@/features/menu-items/components/choice-list-editor";
import { VideoLinkField } from "@/features/menu-items/components/video-link-field";
import { DishPhotoField } from "@/features/menu-items/components/dish-photo-field";
import type { Category, MenuItemRecord } from "@/types";
import { cn } from "@/lib/utils";
import { ROUTES } from "@/constants/routes";
import Link from "next/link";
import { ImagePlus, Plus, ScanLine, Search, Sparkles, Trash2 } from "lucide-react";
import { NextStepCard } from "@/features/dashboard/components/next-step";
import { PopularDishesDialog } from "@/features/menu-items/components/popular-dishes-dialog";
import { ScanMenuDialog } from "@/features/menu-items/components/scan-menu-dialog";
import { SuggestInput } from "@/components/shared/suggest-input";
import { CATALOG_CATEGORIES, CATALOG_DISHES } from "@/data/dish-catalog";
import {
  foldSpelling,
  matchCatalogCategory,
  regionFromAddress,
  searchDishes,
} from "@/lib/menu/catalog-search";
import { newChoiceId } from "@/lib/menu/choices";
import { catalogPhoto, matchDishPhoto, shownPhoto } from "@/lib/menu/dish-photos";
import { usePlatform } from "@/lib/platform/use-platform";
import { SharedDishDialog } from "@/features/menu-items/components/shared-dish-dialog";
import { SharedMenuNote, SkippedDishes, followerNames, mainMenuName } from "@/features/branches/components/shared-menu-note";
import { hasOwnPrice } from "@/features/branches/lib/shared-prices";
import { AddPhotosBar } from "@/features/menu-items/components/add-photos-bar";
import { t, tMessage } from "@/lib/i18n/owner";
import { AppSelect } from "@/components/ui/app-select";
import { useRetry } from "@/lib/hooks/use-retry";
import { LoadProblem } from "@/components/shared/load-problem";

const UNCATEGORIZED = "uncategorized";

const DIET_OPTIONS = [
  { id: "veg", label: "Veg" },
  { id: "non-veg", label: "Non-veg" },
] as const;

const EXTRA_TAGS = [
  { id: "vegan", label: "Vegan" },
  { id: "gf", label: "Gluten-free" },
] as const;

const emptyForm: MenuItemInput = {
  categoryId: "",
  name: "",
  description: "",
  price: 0,
  badge: "",
  tags: [],
  isAvailable: true,
  imageUrl: "",
  variants: [],
  addons: [],
  videoUrl: "",
};

export function MenuItemsManager() {
  const { restaurant, branches, loading: restaurantLoading } = useOwnerRestaurant();
  const [pricing, setPricing] = useState<MenuItemRecord | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItemRecord | null>(null);
  const [form, setForm] = useState<MenuItemInput>(emptyForm);
  /** The owner chose, uploaded or removed a photo: stop choosing for them. */
  const [photoTouched, setPhotoTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [popularOpen, setPopularOpen] = useState(false);
  const platform = usePlatform();
  const [scanOpen, setScanOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<MenuItemRecord | null>(null);
  const [removingSamples, setRemovingSamples] = useState(false);
  /** Shared dishes are tidied up at the main branch. */
  const ownItems = useMemo(() => items.filter((item) => !item.sharedId), [items]);
  const samples = useMemo(() => ownItems.filter(isSampleDish), [ownItems]);

  const region = regionFromAddress(restaurant?.address);
  const existingNames = useMemo(
    () => new Set(items.map((item) => foldSpelling(item.name))),
    [items],
  );
  const nameSuggestions = useMemo(
    () =>
      editing
        ? []
        : searchDishes(form.name, { region, exclude: existingNames }),
    [editing, form.name, region, existingNames],
  );

  /** Keeps our photo in step with the name and veg mark until the owner picks one. */
  function withPhoto(next: MenuItemInput): MenuItemInput {
    if (photoTouched) return next;
    return { ...next, imageUrl: matchDishPhoto(next.name, next.tags, platform)?.url ?? "" };
  }

  /** Fill the form from a catalogue dish, keeping anything already typed. */
  function applyDish(dishId: string) {
    const dish = CATALOG_DISHES.find((d) => d.id === dishId);
    if (!dish) return;
    const ownerCategory = categories.find(
      (c) => matchCatalogCategory(c.name)?.id === dish.categoryId,
    );
    setForm((prev) => ({
      ...prev,
      name: dish.name,
      categoryId: ownerCategory?.id ?? prev.categoryId,
      description: prev.description || dish.description,
      tags: prev.tags.length ? prev.tags : dish.tags,
      imageUrl: photoTouched ? prev.imageUrl : catalogPhoto(dish.id, platform),
      variants:
        prev.variants.length || !dish.portions.length
          ? prev.variants
          : dish.portions.map((name) => ({ id: newChoiceId(), name, price: 0 })),
    }));
  }

  const refresh = useCallback(async () => {
    if (!restaurant) return;
    // Loading starts true and only turns off: reloads after a save keep the
    // list on screen instead of flashing back to the skeleton.
    try {
      const [nextCategories, nextItems] = await Promise.all([
        listCategories(restaurant.id),
        listMenuItems(restaurant.id),
      ]);
      setCategories(nextCategories);
      setItems(nextItems);
      setLoading(false);
      setFailed(null);
    } catch (err) {
      // An empty list here would look like the dishes are gone.
      setFailed(getErrorMessage(err));
    }
  }, [restaurant]);
  useRetry(failed !== null, refresh);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the load
    void refresh();
  }, [refresh]);

  function openCreate(categoryId = categories[0]?.id ?? "") {
    setEditing(null);
    setForm({ ...emptyForm, categoryId });
    setPhotoTouched(false);
    setMoreOpen(false);
    setOpen(true);
  }

  function openEdit(item: MenuItemRecord) {
    if (item.sharedId) {
      setPricing(item);
      return;
    }
    setEditing(item);
    setForm({
      categoryId: item.categoryId,
      name: item.name,
      description: item.description ?? "",
      price: item.price,
      badge: item.badge ?? "",
      tags: item.tags,
      isAvailable: item.isAvailable,
      imageUrl: item.imageUrl ?? "",
      variants: item.variants,
      addons: item.addons,
      videoUrl: item.videoUrl ?? "",
    });
    // Never swap a saved dish's photo behind the owner's back.
    setPhotoTouched(true);
    setMoreOpen(false);
    setOpen(true);
  }

  function toggleTag(tag: string) {
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((t) => t !== tag)
        : [...prev.tags, tag],
    }));
  }

  /** Veg or non-veg, never both; tapping the chosen one again clears it. */
  function setDiet(diet: (typeof DIET_OPTIONS)[number]["id"]) {
    setForm((prev) => {
      const others = prev.tags.filter((tag) => tag !== "veg" && tag !== "non-veg");
      return withPhoto({ ...prev, tags: prev.tags.includes(diet) ? others : [diet, ...others] });
    });
  }

  async function onSave(addAnother: boolean) {
    if (!restaurant) return;
    const parsed = menuItemSchema.safeParse({
      ...form,
      // Legacy readers (billing, CSV export) see the lowest portion price.
      price: form.variants.length
        ? Math.min(...form.variants.map((v) => v.price))
        : form.price,
    });
    if (!parsed.success) {
      toast.error(tMessage(parsed.error.issues[0]?.message, "Invalid form"));
      return;
    }
    // A ₹0 dish is almost always a price that was never typed.
    const unpriced = form.variants.length
      ? form.variants.find((v) => !(v.price > 0))
      : !(form.price > 0)
        ? { name: "" }
        : undefined;
    if (unpriced) {
      toast.error(
        unpriced.name
          ? t("Add a price for “{name}”", { name: unpriced.name })
          : t("Add a price for this dish"),
      );
      return;
    }

    setPending(true);
    try {
      if (editing) {
        await updateMenuItem(editing.id, parsed.data);
        toast.success(t("Item updated"));
      } else {
        await createMenuItem(restaurant.id, parsed.data, items.length);
        toast.success(t("Item created"));
      }
      if (addAnother) {
        // Same category, empty form, cursor back on the name.
        setForm({ ...emptyForm, categoryId: parsed.data.categoryId });
        setPhotoTouched(false);
        setMoreOpen(false);
        document.getElementById("item-name")?.focus();
      } else {
        setOpen(false);
      }
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function toggleSoldOut(item: MenuItemRecord) {
    const next = !item.isAvailable;
    // Optimistic: the switch should feel instant during service.
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isAvailable: next } : i)));
    try {
      await setMenuItemAvailability(item.id, next);
      toast.success(next ? t("{name} is back on the menu", { name: item.name }) : t("{name} marked sold out", { name: item.name }));
    } catch (err) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !next } : i)));
      toast.error(getErrorMessage(err));
    }
  }

  async function savePrice(item: MenuItemRecord, price: number) {
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, price, updatedAt: new Date().toISOString() } : i)),
    );
    try {
      await setMenuItemPrice(item.id, price);
      toast.success(t("Price saved"));
    } catch (err) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? item : i)));
      toast.error(getErrorMessage(err));
    }
  }

  async function onDelete() {
    if (!deleting) return;
    setPending(true);
    try {
      await deleteMenuItem(deleting.id);
      setDeleting(null);
      toast.success(deleting.sharedId ? t("{name} is no longer sold here", { name: deleting.name }) : t("Item deleted"));
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function removeSamples() {
    setPending(true);
    try {
      await deleteMenuItems(samples.map((item) => item.id));
      setRemovingSamples(false);
      toast.success(t("Sample dishes removed"));
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const search = query.trim().toLowerCase();
  const shown = search ? items.filter((item) => item.name.toLowerCase().includes(search)) : items;

  /** One card per category, in menu order; dishes whose category is gone go last. */
  const groups = [
    ...categories.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      items: shown.filter((item) => item.categoryId === c.id),
    })),
    {
      id: UNCATEGORIZED,
      name: t("Uncategorized"),
      icon: "",
      items: shown.filter((item) => !categories.some((c) => c.id === item.categoryId)),
    },
  ].filter((g) => g.items.length > 0);

  const follows = Boolean(restaurant?.menuFrom);
  const followers = restaurant ? followerNames(restaurant, branches) : "";
  const itemDetails = (item: MenuItemRecord) =>
    [
      hasOwnPrice(item) ? t("Own price") : "",
      follows && !item.sharedId ? t("Only at this branch") : "",
      item.badge,
      item.variants.length ? item.variants.map((v) => v.name).join(" / ") : "",
      item.addons.length
        ? item.addons.length === 1
          ? t("1 add-on")
          : t("{n} add-ons", { n: item.addons.length })
        : "",
      item.videoUrl ? t("Video") : "",
    ]
      .filter(Boolean)
      .join(" · ");

  if (loading && failed !== null) return <LoadProblem onRetry={refresh} detail={failed} />;
  if (restaurantLoading || loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  const currency = restaurant?.currency ?? "₹";
  const portionsEditor = (
    <ChoiceListEditor
      label={t("Portions / sizes")}
      hint={t("Optional. Guests pick one — e.g. Half / Full, Regular / Large. Each has its own price.")}
      addLabel={form.variants.length ? t("Add portion") : t("Add portions")}
      namePlaceholder="Half"
      currency={currency}
      max={MAX_VARIANTS}
      value={form.variants}
      starterRows={[
        { name: "Half", price: Math.round(form.price * 0.6) || 0 },
        { name: "Full", price: form.price || 0 },
      ]}
      onChange={(variants) => setForm((prev) => ({ ...prev, variants }))}
    />
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t("Menu Items")}
        description={t("Tap a dish to edit it. Change a price right in the list.")}
        action={
          categories.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {platform.scanOn && !follows ? (
                <Button variant="outline" size="lg" onClick={() => setScanOpen(true)}>
                  <ScanLine className="size-4" aria-hidden />
                  {t("Scan my menu")}
                </Button>
              ) : null}
              {follows ? null : (
                <Button variant="outline" size="lg" onClick={() => setPopularOpen(true)}>
                  <Sparkles className="size-4" aria-hidden />
                  {t("Add popular dishes")}
                </Button>
              )}
              <Button size="lg" onClick={() => openCreate()}>
                <Plus className="size-4" aria-hidden />
                {t("Add item")}
              </Button>
            </div>
          ) : undefined
        }
      />

      {restaurant ? (
        <SharedMenuNote
          restaurant={restaurant}
          branches={branches}
          page={ROUTES.menuItems}
          follows={t("This menu follows {name}. Here you set this branch’s prices, sold out and extra dishes.", { name: mainMenuName(restaurant, branches) })}
        />
      ) : null}

      {samples.length > 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-brand-tint p-4">
          <p className="min-w-0 flex-1 basis-60 text-sm text-foreground">
            <span className="font-semibold">
              {samples.length === 1
                ? t("1 dish here is a sample.")
                : t("{n} dishes here are samples.", { n: samples.length })}
            </span>{" "}
            {t("Set your price to keep one, or remove them all.")}
          </p>
          <Button variant="outline" onClick={() => setRemovingSamples(true)}>
            {t("Remove samples")}
          </Button>
        </div>
      ) : null}

      <AddPhotosBar items={ownItems} onAdded={refresh} />

      {items.length > 8 ? (
        <div className="relative mt-6">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            className="pl-10"
            value={query}
            placeholder={t("Search your dishes")}
            aria-label={t("Search your dishes")}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      ) : null}

      <div className="mt-6 space-y-4">
        {categories.length === 0 ? (
          <EmptyState
            title={t("Add a category first")}
            description={
              platform.scanOn
                ? t("Menu items belong to a category. Create one, or scan your printed menu and we’ll set up both.")
                : t("Menu items belong to a category. Create one, then come back here.")
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {platform.scanOn ? (
                  <Button size="lg" onClick={() => setScanOpen(true)}>
                    <ScanLine className="size-4" aria-hidden />
                    {t("Scan my menu")}
                  </Button>
                ) : null}
                <Link href={ROUTES.categories} className={buttonVariants({ size: "lg", variant: "outline" })}>
                  {t("Go to Categories")}
                </Link>
              </div>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            title={t("No menu items yet")}
            description={
              platform.scanOn
                ? t("Take a photo of your printed menu and we’ll type it in, or pick from popular dishes.")
                : t("Pick from popular dishes and just add your prices, or add your own.")
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {platform.scanOn ? (
                  <Button size="lg" onClick={() => setScanOpen(true)}>
                    <ScanLine className="size-4" aria-hidden />
                    {t("Scan my menu")}
                  </Button>
                ) : null}
                <Button size="lg" variant="outline" onClick={() => setPopularOpen(true)}>
                  <Sparkles className="size-4" aria-hidden />
                  {t("Add popular dishes")}
                </Button>
              </div>
            }
          />
        ) : groups.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">{t("No dish matches your search.")}</p>
        ) : null}

        {groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`items-${group.id}`}
            className="overflow-hidden rounded-2xl border border-border bg-card"
          >
            <div className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
              <h2
                id={`items-${group.id}`}
                className="flex min-w-0 items-center gap-2 font-heading text-lg font-semibold text-foreground"
              >
                {group.icon ? <span aria-hidden>{group.icon}</span> : null}
                <span className="truncate">{group.name}</span>
                <span className="font-sans text-sm font-normal text-muted-foreground">{group.items.length}</span>
              </h2>
              {group.id !== UNCATEGORIZED ? (
                <Button
                  variant="ghost"
                  className="text-brand-ink"
                  aria-label={t("Add a dish to {category}", { category: group.name })}
                  onClick={() => openCreate(group.id)}
                >
                  <Plus className="size-4" aria-hidden />
                  {t("Add")}
                </Button>
              ) : null}
            </div>
            <ul className="divide-y divide-border border-t border-border">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2 pr-3 pl-2 sm:pr-4">
                  <button
                    type="button"
                    aria-label={`${t("Edit")}: ${item.name}`}
                    onClick={() => openEdit(item)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30"
                  >
                    {shownPhoto(item.imageUrl, platform) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage thumbnail
                      <img
                        src={shownPhoto(item.imageUrl, platform)}
                        alt=""
                        loading="lazy"
                        className={cn(
                          "size-11 shrink-0 rounded-xl object-cover",
                          !item.isAvailable && "opacity-50 grayscale",
                        )}
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground max-sm:hidden"
                      >
                        <ImagePlus className="size-4.5" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <DietMark tags={item.tags} />
                        <span
                          className={cn(
                            "line-clamp-2 text-sm leading-snug font-semibold",
                            item.isAvailable ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {item.name}
                        </span>
                      </span>
                      {!item.isAvailable || itemDetails(item) ? (
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {!item.isAvailable ? (
                            <span className="font-semibold text-red-700">{t("Sold out")} </span>
                          ) : null}
                          {itemDetails(item)}
                        </span>
                      ) : null}
                    </span>
                  </button>
                  {item.variants.length ? (
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`${t("Edit")}: ${item.name}, ${t("Price")}`}
                      className="shrink-0 rounded-lg px-1 py-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                    >
                      {currency}
                      {priceRange(item)}
                    </button>
                  ) : (
                    <PriceInput
                      key={item.price}
                      item={item}
                      currency={currency}
                      onSave={(price) => void savePrice(item, price)}
                    />
                  )}
                  <Switch
                    checked={item.isAvailable}
                    onCheckedChange={() => void toggleSoldOut(item)}
                    aria-label={`${item.name}: ${t("In stock")}`}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {restaurant?.menuFrom ? <SkippedDishes restaurantId={restaurant.id} version={items} onBack={refresh} /> : null}

      {items.length > 0 ? (
        <NextStepCard
          current={ROUTES.menuItems}
          hint={t("Choose how your menu looks to guests.")}
          className="mt-6"
        />
      ) : null}

      {restaurant && scanOpen ? (
        <ScanMenuDialog
          restaurant={restaurant}
          categories={categories}
          items={items}
          onAdded={refresh}
          onClose={() => setScanOpen(false)}
        />
      ) : null}

      {restaurant ? (
        <PopularDishesDialog
          open={popularOpen}
          onOpenChange={setPopularOpen}
          restaurant={restaurant}
          categories={categories}
          items={items}
          onAdded={refresh}
        />
      ) : null}

      <ConfirmDialog
        open={removingSamples}
        onOpenChange={setRemovingSamples}
        title={t("Remove the sample dishes?")}
        description={samples.map((item) => item.name).join(", ")}
        confirmLabel={t("Remove samples")}
        destructive
        busy={pending}
        onConfirm={removeSamples}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title={
          deleting?.sharedId
            ? t("Stop selling “{name}” at this branch?", { name: deleting.name })
            : t("Delete “{name}”?", { name: deleting?.name ?? "" })
        }
        description={
          deleting?.sharedId
            ? t("Other branches keep it. You can bring it back at the bottom of this page.")
            : [
                t("It disappears from your menu. If you’re only out of it today, mark it sold out instead."),
                followers ? t("It also goes at {names}.", { names: followers }) : "",
              ].join(" ")
        }
        confirmLabel={deleting?.sharedId ? t("Don’t sell here") : t("Delete")}
        destructive
        busy={pending}
        onConfirm={onDelete}
      />

      {pricing && restaurant ? (
        <SharedDishDialog
          item={pricing}
          currency={currency}
          mainName={mainMenuName(restaurant, branches)}
          onClose={() => setPricing(null)}
          onSaved={refresh}
          onTakeOff={() => {
            setPricing(null);
            setDeleting(pricing);
          }}
        />
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? t("Edit item") : t("New item")}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void onSave(false);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="item-name">{t("Dish name")}</Label>
              <SuggestInput
                id="item-name"
                value={form.name}
                placeholder={t("Start typing, e.g. paneer, chai, momos")}
                onChange={(name) => setForm((prev) => withPhoto({ ...prev, name }))}
                heading={t("Suggestions · tap to fill in")}
                suggestions={nameSuggestions.map((dish) => ({
                  key: dish.id,
                  label: dish.name,
                  detail: [
                    t(CATALOG_CATEGORIES.find((c) => c.id === dish.categoryId)?.name ?? ""),
                    dish.portions.join(" / "),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  lead: dish.tags.includes("veg") ? "🟢" : "🔴",
                }))}
                onPick={applyDish}
              />
            </div>

            <div className={cn("grid gap-4", form.variants.length === 0 && "grid-cols-2")}>
              {/* With portions, each one has its own price instead. */}
              {form.variants.length === 0 ? <div className="space-y-2">
                <Label htmlFor="item-price">{t("Price")}</Label>
                <div className="relative">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted-foreground"
                  >
                    {currency}
                  </span>
                  <Input
                    id="item-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    className="pl-9"
                    value={form.price || ""}
                    onChange={(e) => setForm((prev) => ({ ...prev, price: Number(e.target.value) }))}
                  />
                </div>
              </div> : null}
              <div className="min-w-0 space-y-2">
                <Label htmlFor="item-category">{t("Category")}</Label>
                <AppSelect
                  id="item-category"
                  value={form.categoryId}
                  onValueChange={(next) => setForm((prev) => ({ ...prev, categoryId: next }))}
                  placeholder={t("Choose a category")}
                  options={categories.map((category) => ({ value: category.id, label: category.name }))}
                />
              </div>
            </div>

            {form.variants.length > 0 ? portionsEditor : null}

            <div role="group" aria-label={t("Veg or non-veg")} className="grid grid-cols-2 gap-2">
              {DIET_OPTIONS.map((diet) => {
                const active = form.tags.includes(diet.id);
                return (
                  <button
                    key={diet.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDiet(diet.id)}
                    className={cn(
                      "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                      active
                        ? diet.id === "veg"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-red-600 bg-red-50 text-red-900"
                        : "border-input bg-card text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <DietMark tags={[diet.id]} />
                    {t(diet.label)}
                  </button>
                );
              })}
            </div>

            {restaurant ? (
              <DishPhotoField
                restaurantId={restaurant.id}
                dishName={form.name}
                tags={form.tags}
                value={form.imageUrl ?? ""}
                onChange={(imageUrl) => {
                  setPhotoTouched(true);
                  setForm((prev) => ({ ...prev, imageUrl }));
                }}
              />
            ) : null}

            <div className="rounded-xl bg-muted">
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-controls="item-more"
                onClick={() => setMoreOpen(!moreOpen)}
                className="flex w-full items-center justify-between gap-3 rounded-xl p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <span>
                  <span className="block text-sm font-semibold">{t("More options")}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t("Half / full, add-ons, description, badge, video")}
                  </span>
                </span>
                <FoldMark open={moreOpen} />
              </button>
              <div id="item-more" hidden={!moreOpen} className="space-y-5 px-4 pb-4">
                {form.variants.length === 0 ? portionsEditor : null}
                <ChoiceListEditor
                  label={t("Add-ons")}
                  hint={t("Optional extras guests can add — e.g. Extra cheese, Butter naan.")}
                  addLabel="Add an add-on"
                  namePlaceholder="Extra cheese"
                  pricePrefix="+"
                  currency={currency}
                  max={MAX_ADDONS}
                  value={form.addons}
                  onChange={(addons) => setForm((prev) => ({ ...prev, addons }))}
                />
                <div className="space-y-2">
                  <Label htmlFor="item-desc">{t("Description")}</Label>
                  <Textarea
                    id="item-desc"
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="item-badge">{t("Badge")}</Label>
                  <Input
                    id="item-badge"
                    placeholder={t("Chef's Special")}
                    value={form.badge}
                    onChange={(e) => setForm((prev) => ({ ...prev, badge: e.target.value }))}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {EXTRA_TAGS.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={form.tags.includes(tag.id)}
                      onClick={() => toggleTag(tag.id)}
                      className={buttonVariants({ variant: form.tags.includes(tag.id) ? "default" : "outline" })}
                    >
                      {t(tag.label)}
                    </button>
                  ))}
                </div>
                <VideoLinkField
                  value={form.videoUrl ?? ""}
                  onChange={(videoUrl) => setForm((prev) => ({ ...prev, videoUrl }))}
                />
              </div>
            </div>

            <DialogFooter>
              {editing ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-red-700 hover:bg-red-50 hover:text-red-800 sm:mr-auto"
                  onClick={() => {
                    setOpen(false);
                    setDeleting(editing);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                  {t("Delete")}
                </Button>
              ) : (
                <Button type="button" variant="outline" disabled={pending} onClick={() => void onSave(true)}>
                  {t("Save & add another")}
                </Button>
              )}
              <Button type="submit" disabled={pending}>
                {pending ? t("Saving…") : t("Save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const priceRange = (item: MenuItemRecord) => {
  const prices = item.variants.map((v) => v.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? `${low}` : `${low}–${high}`;
};

/** The square-and-dot mark Indian menus use: green for veg, red for non-veg. */
function DietMark({ tags }: { tags: string[] }) {
  const nonVeg = tags.includes("non-veg");
  if (!nonVeg && !tags.includes("veg")) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-3.5 shrink-0 place-items-center rounded-[3px] border-[1.5px]",
        nonVeg ? "border-red-700" : "border-emerald-700",
      )}
    >
      <span className={cn("size-1.5 rounded-full", nonVeg ? "bg-red-700" : "bg-emerald-700")} />
    </span>
  );
}

/** A dish's price in the list: type over it, then Enter or tap away to save. */
function PriceInput({
  item,
  currency,
  onSave,
}: {
  item: MenuItemRecord;
  currency: string;
  onSave: (price: number) => void;
}) {
  const [text, setText] = useState(String(item.price));
  return (
    <label className="flex h-10 w-20 shrink-0 items-center gap-1 rounded-lg border border-field-border bg-field px-2.5 text-sm font-semibold focus-within:border-ring focus-within:bg-card focus-within:ring-3 focus-within:ring-ring/25">
      <span aria-hidden className="font-normal text-muted-foreground">
        {currency}
      </span>
      <input
        inputMode="decimal"
        aria-label={`${t("Price")}: ${item.name}`}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={() => {
          const price = Number(text);
          if (!(price > 0)) setText(String(item.price));
          else if (price !== item.price) onSave(price);
        }}
        className="w-full min-w-0 bg-transparent outline-none"
      />
    </label>
  );
}
