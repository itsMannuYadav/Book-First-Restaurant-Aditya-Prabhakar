"use client";

import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import type { MenuItem } from "@/types";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import { unitPrice } from "@/lib/menu/choices";
import { cn } from "@/lib/utils";
import type { Translate } from "@/lib/i18n/ui-strings";

interface ItemOptionsSheetProps {
  item: MenuItem;
  currency: string;
  onClose: () => void;
  onConfirm: (variantId: string | undefined, addonIds: string[]) => void;
  t: Translate;
}

/**
 * Bottom sheet for picking a portion and add-ons. Rendered inside the menu
 * shell (not a portal) so it inherits the restaurant's theme variables.
 */
export function ItemOptionsSheet({
  item,
  currency,
  onClose,
  onConfirm,
  t,
}: ItemOptionsSheetProps) {
  const titleId = useId();
  const variants = item.variants ?? [];
  const addons = item.addons ?? [];
  const [variantId, setVariantId] = useState<string | undefined>(
    variants[0]?.id,
  );
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  const variant = variants.find((v) => v.id === variantId);
  const chosenAddons = addons.filter((a) => addonIds.includes(a.id));
  const price = unitPrice(item, variant, chosenAddons);

  function toggleAddon(id: string) {
    setAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const optionClass = (active: boolean) =>
    cn(
      "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
      active
        ? "border-[var(--menu-accent)] bg-[var(--menu-pill)]"
        : "border-[var(--menu-border-muted)] hover:border-[var(--menu-border)]",
    );

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label={t("close")}
        data-touch="close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[var(--menu-border)] bg-[var(--menu-page)] p-5 text-[var(--menu-text)] shadow-2xl outline-none sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="menu-heading text-xl font-bold">
              {item.name}
            </h2>
            {item.description ? (
              <p className="mt-1 text-sm text-[var(--menu-muted)]">
                {item.description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
        data-touch="close"
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--menu-border-muted)]"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {variants.length ? (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold">
              {t("choosePortion")}{" "}
              <span className="font-normal text-[var(--menu-muted)]">
                · {t("required")}
              </span>
            </legend>
            <div className="space-y-2">
              {variants.map((v) => (
                <label key={v.id} className={optionClass(v.id === variantId)}>
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name={`${titleId}-variant`}
                      checked={v.id === variantId}
                      onChange={() => setVariantId(v.id)}
                      className="accent-[var(--menu-accent)]"
                    />
                    {v.name}
                  </span>
                  <span className="font-semibold">
                    {formatPrice(currency, v.price)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {addons.length ? (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold">
              {t("addExtras")}{" "}
              <span className="font-normal text-[var(--menu-muted)]">
                · {t("optional")}
              </span>
            </legend>
            <div className="space-y-2">
              {addons.map((a) => {
                const active = addonIds.includes(a.id);
                return (
                  <label key={a.id} className={optionClass(active)}>
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleAddon(a.id)}
                        className="accent-[var(--menu-accent)]"
                      />
                      {a.name}
                    </span>
                    <span className="text-[var(--menu-muted)]">
                      +{formatPrice(currency, a.price)}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <button
          type="button"
          onClick={() => onConfirm(variantId, addonIds)}
          className="mt-6 flex h-12 w-full items-center justify-center rounded-full bg-[image:var(--menu-pill-active)] font-semibold text-[var(--menu-pill-active-text)] shadow-md"
        >
          {t("addPrice")} · {formatPrice(currency, price)}
        </button>
      </div>
    </div>
  );
}
