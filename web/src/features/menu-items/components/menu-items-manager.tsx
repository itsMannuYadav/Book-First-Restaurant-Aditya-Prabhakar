"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  listMenuItems,
  setMenuItemAvailability,
  updateMenuItem,
} from "@/lib/supabase/menu-items";
import { getErrorMessage } from "@/lib/supabase/errors";
import { seedStarterMenu } from "@/lib/supabase/seed-menu";
import { menuItemSchema, type MenuItemInput } from "@/lib/validators/forms";
import { MAX_ADDONS, MAX_VARIANTS } from "@/lib/menu/choices";
import { ChoiceListEditor } from "@/features/menu-items/components/choice-list-editor";
import { VideoLinkField } from "@/features/menu-items/components/video-link-field";
import { DishPhotoField } from "@/features/menu-items/components/dish-photo-field";
import type { Category, MenuItemRecord } from "@/types";
import { cn } from "@/lib/utils";
import { ROUTES } from "@/constants/routes";
import Link from "next/link";
import { ImageIcon, Pencil, Trash2 } from "lucide-react";
import { NextStepCard } from "@/features/dashboard/components/next-step";
import { PopularDishesDialog } from "@/features/menu-items/components/popular-dishes-dialog";
import { SuggestInput } from "@/components/shared/suggest-input";
import { CATALOG_CATEGORIES, CATALOG_DISHES } from "@/data/dish-catalog";
import {
  foldSpelling,
  matchCatalogCategory,
  regionFromAddress,
  searchDishes,
} from "@/lib/menu/catalog-search";
import { newChoiceId } from "@/lib/menu/choices";
import { Sparkles } from "lucide-react";
import { t, tMessage } from "@/lib/i18n/owner";
import { AppSelect } from "@/components/ui/app-select";

const TAG_OPTIONS = [
  { id: "veg", label: "Veg" },
  { id: "non-veg", label: "Non-veg" },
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
  const { restaurant, loading: restaurantLoading } = useOwnerRestaurant();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItemRecord | null>(null);
  const [form, setForm] = useState<MenuItemInput>(emptyForm);
  const [pending, setPending] = useState(false);
  const [popularOpen, setPopularOpen] = useState(false);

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
      await seedStarterMenu(restaurant.id);
      const [nextCategories, nextItems] = await Promise.all([
        listCategories(restaurant.id),
        listMenuItems(restaurant.id),
      ]);
      setCategories(nextCategories);
      setItems(nextItems);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [restaurant]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the load
    void refresh();
  }, [refresh]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...emptyForm,
      categoryId: categories[0]?.id ?? "",
    });
    setOpen(true);
  }

  function openEdit(item: MenuItemRecord) {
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

  async function onSave() {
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
      setOpen(false);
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

  async function onDelete(item: MenuItemRecord) {
    if (!confirm(t("Delete “{name}”?", { name: item.name }))) return;
    try {
      await deleteMenuItem(item.id);
      toast.success(t("Item deleted"));
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  /** One card per category, in menu order; dishes whose category is gone go last. */
  const groups = [
    ...categories.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      items: items.filter((item) => item.categoryId === c.id),
    })),
    {
      id: "uncategorized",
      name: t("Uncategorized"),
      icon: "",
      items: items.filter((item) => !categories.some((c) => c.id === item.categoryId)),
    },
  ].filter((g) => g.items.length > 0);

  const itemDetails = (item: MenuItemRecord) =>
    [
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

  if (restaurantLoading || loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={t("Catalog")}
        title={t("Menu Items")}
        description={t("Add dishes, prices, badges, and dietary tags.")}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPopularOpen(true)}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "gap-2 border-[#14110e]/15 bg-white pointer-coarse:h-11",
              )}
            >
              <Sparkles className="size-4" aria-hidden />
              {t("Add popular dishes")}
            </button>
            <button
              type="button"
              onClick={openCreate}
              disabled={categories.length === 0}
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c] pointer-coarse:h-11",
              )}
            >
              {t("Add item")}
            </button>
          </div>
        }
      />

      {categories.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title={t("Add a category first")}
            description={t("Menu items belong to a category. Create one, then come back here.")}
            action={
              <Link
                href={ROUTES.categories}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                )}
              >
                {t("Go to Categories")}
              </Link>
            }
          />
        </div>
      ) : null}

      <div className="mt-8 space-y-3">
        {categories.length > 0 && items.length === 0 ? (
          <EmptyState
            title={t("No menu items yet")}
            description={t("Pick from popular dishes and just add your prices, or add your own.")}
            action={
              <button
                type="button"
                onClick={() => setPopularOpen(true)}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "gap-2 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                )}
              >
                <Sparkles className="size-4" aria-hidden />
                {t("Add popular dishes")}
              </button>
            }
          />
        ) : null}
        {groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`items-${group.id}`}
            className="overflow-hidden rounded-2xl border border-[#14110e]/8 bg-white/80 shadow-sm"
          >
            <h2
              id={`items-${group.id}`}
              className="flex items-center gap-2 border-b border-[#14110e]/8 bg-[#faf7f1] px-4 py-2 text-sm font-semibold text-[#14110e]"
            >
              {group.icon ? <span aria-hidden>{group.icon}</span> : null}
              {group.name}
              <span className="font-normal text-[#7a7164]">· {group.items.length}</span>
            </h2>
            <ul className="divide-y divide-[#14110e]/6">
              {group.items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 sm:px-4",
                    !item.isAvailable && "bg-red-50/40",
                  )}
                >
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage thumbnail
                    <img
                      src={item.imageUrl}
                      alt=""
                      loading="lazy"
                      className={cn(
                        "size-10 shrink-0 rounded-lg object-cover",
                        !item.isAvailable && "opacity-50 grayscale",
                      )}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#14110e]/5 text-[#7a7164]"
                    >
                      <ImageIcon className="size-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#14110e]">{item.name}</p>
                    <p className="truncate text-xs text-[#7a7164]">
                      <span className="font-semibold text-[#14110e]/80">
                        {restaurant?.currency}
                        {item.variants.length
                          ? `${Math.min(...item.variants.map((v) => v.price))}–${Math.max(...item.variants.map((v) => v.price))}`
                          : item.price}
                      </span>
                      {itemDetails(item) ? ` · ${itemDetails(item)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.isAvailable}
                      aria-label={`${item.name}: ${item.isAvailable ? t("In stock") : t("Sold out")}`}
                      onClick={() => void toggleSoldOut(item)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors pointer-coarse:px-3 pointer-coarse:py-2.5",
                        item.isAvailable
                          ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                          : "bg-red-100 text-red-800 hover:bg-red-200",
                      )}
                    >
                      {item.isAvailable ? t("In stock") : t("Sold out")}
                    </button>
                    <button
                      type="button"
                      title={t("Edit")}
                      aria-label={`${t("Edit")}: ${item.name}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
                      onClick={() => openEdit(item)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      title={t("Delete")}
                      aria-label={`${t("Delete")}: ${item.name}`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" }),
                        "text-red-700 hover:bg-red-50 hover:text-red-800",
                      )}
                      onClick={() => void onDelete(item)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {items.length > 0 ? (
        <NextStepCard
          current={ROUTES.menuItems}
          hint={t("Choose how your menu looks to guests.")}
          className="mt-6"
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t("Edit item") : t("New item")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-2">
              <Label htmlFor="item-category">{t("Category")}</Label>
              <AppSelect
                id="item-category"
                value={form.categoryId}
                onValueChange={(next) =>
                  setForm((prev) => ({ ...prev, categoryId: next }))
                }
                placeholder={t("Choose a category")}
                options={categories.map((category) => ({
                  value: category.id,
                  label: category.name,
                }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="item-name">{t("Name")}</Label>
              <SuggestInput
                id="item-name"
                value={form.name}
                placeholder={t("Start typing, e.g. paneer, chai, momos")}
                onChange={(name) => setForm((prev) => ({ ...prev, name }))}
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
            <div className="space-y-2">
              <Label htmlFor="item-price">{t("Price")}</Label>
              <Input
                id="item-price"
                type="number"
                min={0}
                step="1"
                disabled={form.variants.length > 0}
                aria-describedby={form.variants.length > 0 ? "item-price-hint" : undefined}
                value={form.variants.length > 0 ? "" : form.price}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    price: Number(e.target.value),
                  }))
                }
              />
              {form.variants.length > 0 ? (
                <p id="item-price-hint" className="text-xs text-[#7a7164]">
                  {t("Set by the portions below.")}
                </p>
              ) : null}
            </div>
            <ChoiceListEditor
              label={t("Portions / sizes")}
              hint={t("Optional. Guests pick one — e.g. Half / Full, Regular / Large. Each has its own price.")}
              addLabel={form.variants.length ? t("Add portion") : t("Add portions")}
              namePlaceholder="Half"
              currency={restaurant?.currency ?? "₹"}
              max={MAX_VARIANTS}
              value={form.variants}
              starterRows={[
                { name: "Half", price: Math.round(form.price * 0.6) || 0 },
                { name: "Full", price: form.price || 0 },
              ]}
              onChange={(variants) =>
                setForm((prev) => ({ ...prev, variants }))
              }
            />
            <ChoiceListEditor
              label={t("Add-ons")}
              hint={t("Optional extras guests can add — e.g. Extra cheese, Butter naan.")}
              addLabel="Add an add-on"
              namePlaceholder="Extra cheese"
              pricePrefix="+"
              currency={restaurant?.currency ?? "₹"}
              max={MAX_ADDONS}
              value={form.addons}
              onChange={(addons) => setForm((prev) => ({ ...prev, addons }))}
            />
            <div className="space-y-2">
              <Label htmlFor="item-desc">{t("Description")}</Label>
              <Textarea
                id="item-desc"
                value={form.description}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="item-badge">{t("Badge")}</Label>
              <Input
                id="item-badge"
                placeholder={t("Chef's Special")}
                value={form.badge}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, badge: e.target.value }))
                }
              />
            </div>
            {restaurant ? (
              <DishPhotoField
                restaurantId={restaurant.id}
                value={form.imageUrl ?? ""}
                onChange={(imageUrl) => setForm((prev) => ({ ...prev, imageUrl }))}
              />
            ) : null}
            <VideoLinkField
              value={form.videoUrl ?? ""}
              onChange={(videoUrl) => setForm((prev) => ({ ...prev, videoUrl }))}
            />
            <div className="space-y-2">
              <Label>{t("Tags")}</Label>
              <div className="flex flex-wrap gap-2">
                {TAG_OPTIONS.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={cn(
                      buttonVariants({
                        variant: form.tags.includes(tag.id)
                          ? "default"
                          : "outline",
                        size: "sm",
                      }),
                    )}
                  >
                    {t(tag.label)}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    isAvailable: e.target.checked,
                  }))
                }
              />
              {t("Available")}
            </label>
          </div>
          <DialogFooter>
            <button
              type="button"
              className={cn(buttonVariants())}
              disabled={pending}
              onClick={() => void onSave()}
            >
              {pending ? t("Saving…") : t("Save")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
