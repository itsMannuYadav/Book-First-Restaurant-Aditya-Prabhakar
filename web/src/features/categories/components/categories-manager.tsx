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
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "@/lib/supabase/categories";
import { getErrorMessage } from "@/lib/supabase/errors";
import { categorySchema, type CategoryInput } from "@/lib/validators/forms";
import type { Category } from "@/types";
import { seedStarterMenu } from "@/lib/supabase/seed-menu";
import { cn } from "@/lib/utils";
import { t, tMessage } from "@/lib/i18n/owner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { SuggestInput } from "@/components/shared/suggest-input";
import { CATALOG_CATEGORIES, type CatalogCategory } from "@/data/dish-catalog";
import { matchCatalogCategory, searchCategories } from "@/lib/menu/catalog-search";
import { NextStepCard } from "@/features/dashboard/components/next-step";
import { ROUTES } from "@/constants/routes";

const emptyForm: CategoryInput = {
  name: "",
  icon: "",
  description: "",
  isVisible: true,
};

export function CategoriesManager() {
  const { restaurant, loading: restaurantLoading } = useOwnerRestaurant();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<CategoryInput>(emptyForm);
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
      await seedStarterMenu(restaurant.id);
      setCategories(await listCategories(restaurant.id));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [restaurant]);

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

  async function onDelete(category: Category) {
    if (!confirm(t("Delete “{name}”?", { name: category.name }))) return;
    try {
      await deleteCategory(category.id);
      toast.success(t("Category deleted"));
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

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
        eyebrow={t("Menu structure")}
        title={t("Categories")}
        description={t("Organize your menu into clear sections guests can browse.")}
        action={
          <button
            type="button"
            onClick={openCreate}
            className={cn(buttonVariants({ size: "lg" }), "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]")}
          >
            {t("Add category")}
          </button>
        }
      />

      {missingSections.length > 0 ? (
        <section aria-labelledby="quick-sections" className="mt-6 sm:mt-8">
          <h2 id="quick-sections" className="text-sm font-semibold text-[#14110e]">
            {t("Popular sections")}
          </h2>
          <p className="mt-0.5 text-sm text-[#7a7164]">
            {t("Tap to add. You can rename or remove them later.")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(showAllSections ? missingSections : missingSections.slice(0, 10)).map((section) => (
              <button
                key={section.id}
                type="button"
                disabled={quickAdding !== null}
                onClick={() => void quickAdd(section)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#14110e]/12 bg-white px-3 py-1.5 text-sm font-medium text-[#14110e] transition-colors hover:border-[#14110e]/30 hover:bg-[#faf7f1] disabled:opacity-60 pointer-coarse:py-2"
              >
                <span aria-hidden>{section.icon}</span>
                {t(section.name)}
                {quickAdding === section.id ? (
                  <span className="text-xs text-[#7a7164]">{t("Adding…")}</span>
                ) : (
                  <Plus className="size-3.5 text-[#8a8173]" aria-hidden />
                )}
              </button>
            ))}
            {!showAllSections && missingSections.length > 10 ? (
              <button
                type="button"
                onClick={() => setShowAllSections(true)}
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-[#14110e] underline-offset-4 hover:underline pointer-coarse:py-2"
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
              <button
                type="button"
                onClick={openCreate}
                className={cn(buttonVariants({ size: "lg" }), "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]")}
              >
                {t("Add category")}
              </button>
            }
          />
        ) : (
          <ul className="divide-y divide-[#14110e]/6 overflow-hidden rounded-2xl border border-[#14110e]/8 bg-white/80 shadow-sm">
            {categories.map((category) => (
              <li
                key={category.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 sm:px-4",
                  !category.isVisible && "bg-[#14110e]/[0.03]",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-lg bg-[#14110e]/5 text-lg",
                    !category.isVisible && "opacity-50",
                  )}
                >
                  {category.icon || "🍽️"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-[#14110e]">
                    <span className="truncate">{category.name}</span>
                    {!category.isVisible ? (
                      <span className="shrink-0 rounded-full bg-[#14110e]/8 px-2 py-px text-[11px] font-semibold text-[#5c554a]">
                        {t("Hidden")}
                      </span>
                    ) : null}
                  </p>
                  {category.description ? (
                    <p className="truncate text-xs text-[#7a7164]">{category.description}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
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
                    onClick={() => void onDelete(category)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? t("Edit category") : t("New category")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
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
            <div className="space-y-2">
              <Label htmlFor="cat-icon">{t("Icon (optional emoji)")}</Label>
              <Input
                id="cat-icon"
                value={form.icon}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, icon: e.target.value }))
                }
                placeholder="e.g. 🥗"
              />
            </div>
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
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isVisible}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    isVisible: e.target.checked,
                  }))
                }
              />
              {t("Visible on public menu")}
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
