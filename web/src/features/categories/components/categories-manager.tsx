"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch, SwitchRow } from "@/components/ui/switch";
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
import {
  createCategory,
  deleteCategory,
  listCategories,
  setCategoryVisible,
  updateCategory,
} from "@/lib/supabase/categories";
import { getErrorMessage } from "@/lib/supabase/errors";
import { categorySchema, type CategoryInput } from "@/lib/validators/forms";
import type { Category } from "@/types";
import { cn } from "@/lib/utils";
import { t, tMessage } from "@/lib/i18n/owner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { SuggestInput } from "@/components/shared/suggest-input";
import { CATALOG_CATEGORIES, type CatalogCategory } from "@/data/dish-catalog";
import { matchCatalogCategory, searchCategories } from "@/lib/menu/catalog-search";
import { SharedMenuNote, followerNames, mainMenuName } from "@/features/branches/components/shared-menu-note";
import { NextStepCard } from "@/features/dashboard/components/next-step";
import { ROUTES } from "@/constants/routes";
import { useRetry } from "@/lib/hooks/use-retry";
import { LoadProblem } from "@/components/shared/load-problem";

/** Icons to tap: one of each from the catalogue. */
const ICONS = CATALOG_CATEGORIES.map((c) => c.icon);

const emptyForm: CategoryInput = {
  name: "",
  icon: "",
  description: "",
  isVisible: true,
};

export function CategoriesManager() {
  const { restaurant, branches, loading: restaurantLoading } = useOwnerRestaurant();
  const followers = restaurant ? followerNames(restaurant, branches) : "";
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<CategoryInput>(emptyForm);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [pending, setPending] = useState(false);
  const [quickAdding, setQuickAdding] = useState<string | null>(null);
  const [showAllSections, setShowAllSections] = useState(false);

  // Popular sections the owner doesn't have yet, for one-tap adding.
  const missingSections = useMemo(() => {
    const have = new Set(
      categories.map((c) => matchCatalogCategory(c.name)?.id).filter(Boolean),
    );
    return CATALOG_CATEGORIES.filter((c) => !have.has(c.id));
  }, [categories]);

  const nameSuggestions = useMemo(
    () => (editing ? [] : searchCategories(form.name)),
    [editing, form.name],
  );

  async function quickAdd(section: CatalogCategory) {
    if (!restaurant || quickAdding) return;
    setQuickAdding(section.id);
    try {
      await createCategory(
        restaurant.id,
        {
          name: t(section.name),
          icon: section.icon,
          description: t(section.description),
          isVisible: true,
        },
        categories.length,
      );
      toast.success(t("{name} added", { name: t(section.name) }));
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setQuickAdding(null);
    }
  }

  function applySuggestion(id: string) {
    const section = CATALOG_CATEGORIES.find((c) => c.id === id);
    if (!section) return;
    setForm((prev) => ({
      ...prev,
      name: t(section.name),
      icon: prev.icon || section.icon,
      description: prev.description || t(section.description),
    }));
  }

  const refresh = useCallback(async () => {
    if (!restaurant) return;
    // Loading starts true and only turns off: reloads after a save keep the
    // list on screen instead of flashing back to the skeleton.
    try {
      setCategories(await listCategories(restaurant.id));
      setLoading(false);
      setFailed(null);
    } catch (err) {
      // An empty list here would look like the dishes are gone.
      setFailed(getErrorMessage(err));
    }
  }, [restaurant]);
  useRetry(failed !== null, refresh);

  useEffect(() => {
     
    void refresh();
  }, [refresh]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(category: Category) {
    setEditing(category);
    setForm({
      name: category.name,
      icon: category.icon ?? "",
      description: category.description ?? "",
      isVisible: category.isVisible,
    });
    setOpen(true);
  }

  async function onSave() {
    if (!restaurant) return;
    const parsed = categorySchema.safeParse(form);
    if (!parsed.success) {
      toast.error(tMessage(parsed.error.issues[0]?.message, "Invalid form"));
      return;
    }

    setPending(true);
    try {
      if (editing) {
        await updateCategory(editing.id, parsed.data);
        toast.success(t("Category updated"));
      } else {
        await createCategory(
          restaurant.id,
          parsed.data,
          categories.length,
        );
        toast.success(t("Category created"));
      }
      setOpen(false);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function toggleVisible(category: Category) {
    const show = (isVisible: boolean) =>
      setCategories((prev) => prev.map((c) => (c.id === category.id ? { ...c, isVisible } : c)));
    show(!category.isVisible);
    try {
      await setCategoryVisible(category.id, !category.isVisible);
    } catch (err) {
      show(category.isVisible);
      toast.error(getErrorMessage(err));
    }
  }

  async function onDelete() {
    if (!deleting) return;
    setPending(true);
    try {
      await deleteCategory(deleting.id);
      setDeleting(null);
      toast.success(t("Category deleted"));
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (loading && failed !== null) return <LoadProblem onRetry={refresh} detail={failed} />;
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
        title={t("Categories")}
        description={t("Organize your menu into clear sections guests can browse.")}
        action={
          <Button size="lg" onClick={openCreate}>
              <Plus className="size-4" aria-hidden />
              {t("Add category")}
            </Button>
        }
      />

      {restaurant ? (
        <SharedMenuNote
          restaurant={restaurant}
          branches={branches}
          page={ROUTES.categories}
          follows={t("These sections follow {name}. Here you can hide one at this branch, or add your own.", { name: mainMenuName(restaurant, branches) })}
        />
      ) : null}

      {missingSections.length > 0 && !restaurant?.menuFrom ? (
        <section aria-labelledby="quick-sections" className="mt-6 sm:mt-8">
          <h2 id="quick-sections" className="text-sm font-semibold text-foreground">
            {t("Popular sections")}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("Tap to add. You can rename or remove them later.")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(showAllSections ? missingSections : missingSections.slice(0, 10)).map((section) => (
              <button
                key={section.id}
                type="button"
                disabled={quickAdding !== null}
                onClick={() => void quickAdd(section)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-muted disabled:opacity-60 pointer-coarse:py-2"
              >
                <span aria-hidden>{section.icon}</span>
                {t(section.name)}
                {quickAdding === section.id ? (
                  <span className="text-xs text-muted-foreground">{t("Adding…")}</span>
                ) : (
                  <Plus className="size-3.5 text-muted-foreground" aria-hidden />
                )}
              </button>
            ))}
            {!showAllSections && missingSections.length > 10 ? (
              <button
                type="button"
                onClick={() => setShowAllSections(true)}
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-foreground underline-offset-4 hover:underline pointer-coarse:py-2"
              >
                {t("+{n} more", { n: missingSections.length - 10 })}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="mt-8 space-y-3">
        {categories.length === 0 ? (
          <EmptyState
            title={t("No categories yet")}
            description={t("Add your first section — Starters, Mains, Desserts — then fill it with dishes.")}
            action={
              <Button size="lg" onClick={openCreate}>
              <Plus className="size-4" aria-hidden />
              {t("Add category")}
            </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {categories.map((category) => (
              <li
                key={category.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 sm:px-4",
                  !category.isVisible && "bg-foreground/[0.03]",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-xl",
                    !category.isVisible && "opacity-50",
                  )}
                >
                  {category.icon || "🍽️"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span className="truncate">{category.name}</span>
                    {!category.isVisible ? (
                      <span className="shrink-0 rounded-full bg-foreground/8 px-2 py-px text-[11px] font-semibold text-muted-foreground">
                        {t("Hidden")}
                      </span>
                    ) : null}
                  </p>
                  {category.description ? (
                    <p className="truncate text-xs text-muted-foreground">{category.description}</p>
                  ) : null}
                </div>
                {category.sharedId ? (
                  <Switch
                    checked={category.isVisible}
                    onCheckedChange={() => void toggleVisible(category)}
                    aria-label={`${category.name}: ${t("Visible on public menu")}`}
                  />
                ) : <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title={t("Edit")}
                    aria-label={`${t("Edit")}: ${category.name}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
                    onClick={() => openEdit(category)}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    title={t("Delete")}
                    aria-label={`${t("Delete")}: ${category.name}`}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "icon-sm" }),
                      "text-red-700 hover:bg-red-50 hover:text-red-800",
                    )}
                    onClick={() => setDeleting(category)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {categories.length > 0 ? (
        <NextStepCard
          current={ROUTES.categories}
          hint={t("Fill your sections with dishes and prices.")}
          className="mt-6"
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title={t("Delete “{name}”?", { name: deleting?.name ?? "" })}
        description={[
          t("To take it off the menu for now, edit it and turn off “Visible on public menu”."),
          followers ? t("It also goes at {names}.", { names: followers }) : "",
        ].join(" ")}
        confirmLabel={t("Delete")}
        destructive
        busy={pending}
        onConfirm={onDelete}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? t("Edit category") : t("New category")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="cat-name">{t("Category name")}</Label>
              <SuggestInput
                id="cat-name"
                placeholder={t("e.g. Starters & Small Plates")}
                value={form.name}
                onChange={(name) => setForm((prev) => ({ ...prev, name }))}
                heading={t("Suggestions")}
                suggestions={nameSuggestions.map((c) => ({
                  key: c.id,
                  label: t(c.name),
                  detail: t(c.description),
                  lead: c.icon,
                }))}
                onPick={applySuggestion}
              />
            </div>
            <fieldset>
              <legend className="text-sm leading-none font-semibold">{t("Icon")}</legend>
              <div className="mt-2 grid grid-cols-8 gap-1">
                {/* The owner's current icon leads, in case it isn't in the list. */}
                {[...new Set([...(editing?.icon ? [editing.icon] : []), ...ICONS])].map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    aria-label={icon}
                    aria-pressed={form.icon === icon}
                    onClick={() => setForm((prev) => ({ ...prev, icon: prev.icon === icon ? "" : icon }))}
                    className={cn(
                      "grid aspect-square place-items-center rounded-xl text-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                      form.icon === icon ? "bg-brand-tint ring-2 ring-primary" : "hover:bg-muted",
                    )}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="cat-desc">{t("Short description")}</Label>
              <Textarea
                id="cat-desc"
                placeholder={t("e.g. Light bites to start the meal")}
                value={form.description}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
              />
            </div>
            <SwitchRow
              id="cat-visible"
              title={t("Visible on public menu")}
              checked={form.isVisible}
              onCheckedChange={(isVisible) => setForm((prev) => ({ ...prev, isVisible }))}
            />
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
