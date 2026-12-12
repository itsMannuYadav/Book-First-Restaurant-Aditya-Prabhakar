"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ExternalLink, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { listCategories } from "@/lib/firebase/categories";
import { listMenuItems } from "@/lib/firebase/menu-items";
import {
  saveLanguageTranslations,
  updateMenuLanguages,
} from "@/lib/firebase/translations";
import {
  MENU_LANGUAGES,
  MENU_LANGUAGE_CODES,
  MAX_TRANSLATION_LENGTH,
  type MenuLanguage,
} from "@/lib/i18n/languages";
import { baseLanguageOf, parseLanguageList } from "@/lib/i18n/content";
import { ROUTES } from "@/constants/routes";
import { ownerFetch } from "@/lib/owner/api-client";
import { cn } from "@/lib/utils";
import {
  buildFieldGroups,
  draftFromStored,
  draftToPayload,
  readDraft,
  writeDraft,
  type Draft,
} from "@/features/translations/lib/fields";
import type { Category, MenuItemRecord } from "@/types";

const fieldClass =
  "w-full rounded-lg border border-[#14110e]/15 bg-white px-3 py-2 text-sm text-[#14110e] outline-none transition-colors focus:border-[#9a7631]";

export function TranslationsManager() {
  const { restaurant, loading, refresh } = useOwnerRestaurant();
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [items, setItems] = useState<MenuItemRecord[] | null>(null);
  const [selected, setSelected] = useState<MenuLanguage | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<MenuLanguage, Draft>>>({});
  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);

  const restaurantId = restaurant?.id;
  const fetchMenu = useCallback(
    () =>
      restaurantId
        ? Promise.all([listCategories(restaurantId), listMenuItems(restaurantId)])
        : Promise.resolve(null),
    [restaurantId],
  );
  const loadMenu = useCallback(async () => {
    const menu = await fetchMenu();
    if (!menu) return;
    setCategories(menu[0]);
    setItems(menu[1]);
  }, [fetchMenu]);

  useEffect(() => {
    let active = true;
    fetchMenu()
      .then((menu) => {
        if (!active || !menu) return;
        setCategories(menu[0]);
        setItems(menu[1]);
      })
      .catch(() => toast.error("Couldn’t load your menu."));
    return () => {
      active = false;
    };
  }, [fetchMenu]);

  const base = baseLanguageOf(restaurant?.baseLanguage);
  const enabled = useMemo(
    () => parseLanguageList(restaurant?.menuLanguages).filter((l) => l !== base),
    [restaurant?.menuLanguages, base],
  );
  const lang = selected && enabled.includes(selected) ? selected : enabled[0];

  const groups = useMemo(
    () =>
      restaurant && categories && items
        ? buildFieldGroups(restaurant, categories, items)
        : [],
    [restaurant, categories, items],
  );
  const allFields = useMemo(() => groups.flatMap((g) => g.fields), [groups]);

  const storedDraft = useMemo(
    () =>
      lang && restaurant && categories && items
        ? draftFromStored(lang, restaurant, categories, items)
        : {},
    [lang, restaurant, categories, items],
  );
  const draft = (lang && drafts[lang]) || storedDraft;
  const dirty = Boolean(lang && drafts[lang]);
  const doneCount = allFields.filter((f) => readDraft(draft, f).trim()).length;

  async function toggleLanguage(code: MenuLanguage) {
    if (!restaurant) return;
    const next = enabled.includes(code)
      ? enabled.filter((l) => l !== code)
      : [...enabled, code];
    try {
      await updateMenuLanguages(restaurant.id, base, next);
      await refresh();
      if (!enabled.includes(code)) setSelected(code);
      toast.success(
        enabled.includes(code)
          ? `${MENU_LANGUAGES[code].name} hidden from guests. Its translations are kept.`
          : `${MENU_LANGUAGES[code].name} added. Guests can switch to it once you add translations.`,
      );
    } catch {
      toast.error("Couldn’t update languages.");
    }
  }

  function update(fieldId: string, value: string) {
    if (!lang) return;
    const field = allFields.find((f) => f.id === fieldId);
    if (!field) return;
    setDrafts((prev) => ({ ...prev, [lang]: writeDraft(draft, field, value) }));
  }

  async function save() {
    if (!restaurant || !lang || !categories || !items) return;
    setSaving(true);
    try {
      await saveLanguageTranslations(
        restaurant.id,
        lang,
        draftToPayload(draft, categories, items),
      );
      await Promise.all([refresh(), loadMenu()]);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[lang];
        return next;
      });
      toast.success(`${MENU_LANGUAGES[lang].name} translations saved.`);
    } catch {
      toast.error("Couldn’t save translations. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function autoTranslate() {
    if (!lang) return;
    const empty = allFields.filter((f) => !readDraft(draft, f).trim());
    if (empty.length === 0) return;
    setTranslating(true);
    try {
      const { translations } = await ownerFetch<{
        translations: Record<string, string>;
      }>("/api/owner/translate", {
        method: "POST",
        body: JSON.stringify({
          lang,
          texts: empty.slice(0, 200).map((f) => ({ id: f.id, text: f.source })),
        }),
      });
      let next = draft;
      let filled = 0;
      for (const f of empty) {
        const value = translations[f.id];
        if (value && !readDraft(next, f).trim()) {
          next = writeDraft(next, f, value);
          filled += 1;
        }
      }
      setDrafts((prev) => ({ ...prev, [lang]: next }));
      toast.success(
        `Filled ${filled} field${filled === 1 ? "" : "s"}. Check them, then save.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Auto-translate failed.");
    } finally {
      setTranslating(false);
    }
  }

  if (loading || !restaurant || !categories || !items) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-32 w-full max-w-3xl" />
      </div>
    );
  }

  const menuUrl = `${ROUTES.publicMenu(restaurant.slug)}${lang ? `?lang=${lang}` : ""}`;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Menu"
        title="Languages"
        description="Let guests read your menu in their own language. Untranslated text shows in English, so you can start with your best-sellers."
        action={
          lang ? (
            <Link
              href={menuUrl}
              target="_blank"
              className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
            >
              Preview in {MENU_LANGUAGES[lang].name}
              <ExternalLink className="size-4" aria-hidden />
            </Link>
          ) : null
        }
      />

      <fieldset className="mt-8 rounded-2xl border border-[#14110e]/10 bg-white/70 p-5">
        <legend className="px-1 text-sm font-medium text-[#14110e]">
          Languages on your menu
        </legend>
        <p className="text-sm text-[#7a7164]">
          {MENU_LANGUAGES[base].name} is your menu’s main language. Turn on the
          others your guests speak. Guests see a language switcher once at
          least one is on.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {MENU_LANGUAGE_CODES.filter((c) => c !== base).map((code) => {
            const on = enabled.includes(code);
            return (
              <button
                key={code}
                type="button"
                aria-pressed={on}
                onClick={() => void toggleLanguage(code)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                  on
                    ? "border-[#14110e] bg-[#14110e] text-white"
                    : "border-[#14110e]/15 bg-white text-[#14110e] hover:border-[#14110e]/40",
                )}
              >
                <span lang={code}>{MENU_LANGUAGES[code].native}</span>
                <span className="ml-1.5 opacity-70">{MENU_LANGUAGES[code].name}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {!lang ? (
        <p className="mt-8 rounded-2xl border border-dashed border-[#14110e]/20 px-5 py-10 text-center text-[#7a7164]">
          Turn on a language above to start translating.
        </p>
      ) : (
        <section className="mt-8" aria-label="Translations">
          <div className="sticky top-0 z-10 -mx-2 flex flex-wrap items-center gap-3 border-b border-[#14110e]/10 bg-[#f6f1e8]/95 px-2 py-3 backdrop-blur">
            {enabled.length > 1 ? (
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Language to edit">
                {enabled.map((code) => (
                  <button
                    key={code}
                    type="button"
                    role="tab"
                    aria-selected={code === lang}
                    onClick={() => setSelected(code)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium",
                      code === lang
                        ? "bg-[#14110e] text-white"
                        : "text-[#14110e] hover:bg-[#14110e]/5",
                    )}
                  >
                    {MENU_LANGUAGES[code].name}
                    {drafts[code] ? " •" : ""}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm font-medium text-[#14110e]">
                {MENU_LANGUAGES[lang].name}
              </p>
            )}
            <p className="text-sm text-[#7a7164]">
              {doneCount} of {allFields.length} translated
            </p>
            <div className="ml-auto flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={translating || doneCount === allFields.length}
                onClick={() => void autoTranslate()}
                className="gap-2"
              >
                <Sparkles className="size-4" aria-hidden />
                {translating ? "Translating…" : "Auto-fill empty"}
              </Button>
              <Button
                type="button"
                disabled={!dirty || saving}
                onClick={() => void save()}
              >
                {saving ? "Saving…" : dirty ? "Save" : "Saved"}
              </Button>
            </div>
          </div>

          <div className="mt-6 space-y-8">
            {groups.map((group) => (
              <div key={group.title}>
                <h2 className="font-[family-name:var(--font-serif-display)] text-xl font-bold text-[#14110e]">
                  {group.title}
                </h2>
                <div className="mt-3 divide-y divide-[#14110e]/8 rounded-2xl border border-[#14110e]/10 bg-white/70">
                  {group.fields.map((field) => {
                    const inputId = `tr-${field.id}`;
                    const value = readDraft(draft, field);
                    return (
                      <div
                        key={field.id}
                        className="grid gap-2 px-4 py-3 md:grid-cols-2 md:gap-4"
                      >
                        <label htmlFor={inputId} className="min-w-0">
                          <span className="text-xs font-medium tracking-wide text-[#8a8173] uppercase">
                            {field.label}
                          </span>
                          <span className="mt-0.5 block text-sm text-[#14110e]">
                            {field.source}
                          </span>
                        </label>
                        {field.multiline ? (
                          <textarea
                            id={inputId}
                            lang={lang}
                            rows={2}
                            maxLength={MAX_TRANSLATION_LENGTH}
                            value={value}
                            onChange={(e) => update(field.id, e.target.value)}
                            className={fieldClass}
                          />
                        ) : (
                          <input
                            id={inputId}
                            lang={lang}
                            maxLength={MAX_TRANSLATION_LENGTH}
                            value={value}
                            onChange={(e) => update(field.id, e.target.value)}
                            className={cn(fieldClass, "h-10 self-start")}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <p className="mt-8 text-sm text-[#7a7164]">
            Changed a dish’s English text? Its translation doesn’t update on its
            own. Review this page after big menu edits.
          </p>
        </section>
      )}
    </div>
  );
}
