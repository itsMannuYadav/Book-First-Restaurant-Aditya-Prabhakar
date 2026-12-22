"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  DietFilter,
  MenuItem,
  MenuItemChoice,
  MenuThemeId,
  MenuViewId,
  PublicMenuData,
} from "@/types";
import { filterCategories } from "@/features/menu-public/lib/filter-menu";
import { describeChoices, lineKey, unitPrice } from "@/lib/menu/choices";

export interface SelectionLine {
  /** Unique per dish + choices; use for increment / decrement. */
  key: string;
  item: MenuItem;
  variant?: MenuItemChoice;
  addons: MenuItemChoice[];
  /** e.g. "Large · Oat milk" */
  detail?: string;
  unitPrice: number;
  quantity: number;
}

interface SelectionEntry {
  itemId: string;
  variantId?: string;
  addonIds: string[];
  quantity: number;
}

export function usePublicMenu(menu: PublicMenuData) {
  const [theme, setTheme] = useState<MenuThemeId>(menu.restaurant.theme);
  const [view, setView] = useState<MenuViewId>(menu.restaurant.menuView ?? "full");

  // A link can open a view directly: /m/slug?view=compact (or ?view=full).
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("view");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the link once on the client
    if (wanted === "compact" || wanted === "full") setView(wanted);
  }, []);
  const [dietFilter, setDietFilter] = useState<DietFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selection, setSelection] = useState<Record<string, SelectionEntry>>(
    {},
  );
  const [isSelectionOpen, setIsSelectionOpen] = useState(false);

  const filteredCategories = useMemo(
    () => filterCategories(menu.categories, dietFilter, searchQuery),
    [menu.categories, dietFilter, searchQuery],
  );

  const itemLookup = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const category of menu.categories) {
      for (const item of category.items) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [menu.categories]);

  const selectionLines = useMemo((): SelectionLine[] => {
    const lines: SelectionLine[] = [];
    for (const [key, entry] of Object.entries(selection)) {
      const item = itemLookup.get(entry.itemId);
      if (!item || entry.quantity <= 0) continue;
      const variant = item.variants?.find((v) => v.id === entry.variantId);
      if (item.variants?.length && !variant) continue;
      const addons = (item.addons ?? []).filter((a) =>
        entry.addonIds.includes(a.id),
      );
      lines.push({
        key,
        item,
        variant,
        addons,
        detail: describeChoices(variant, addons),
        unitPrice: unitPrice(item, variant, addons),
        quantity: entry.quantity,
      });
    }
    return lines;
  }, [selection, itemLookup]);

  /** Total quantity per dish across all its choice combinations. */
  const quantityByItem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const line of selectionLines) {
      map[line.item.id] = (map[line.item.id] ?? 0) + line.quantity;
    }
    return map;
  }, [selectionLines]);

  const selectionCount = useMemo(
    () => selectionLines.reduce((sum, line) => sum + line.quantity, 0),
    [selectionLines],
  );

  const selectionTotal = useMemo(
    () =>
      selectionLines.reduce(
        (sum, line) => sum + line.unitPrice * line.quantity,
        0,
      ),
    [selectionLines],
  );

  /** Add one of a dish with the given choices (merges with a matching line). */
  const addItem = useCallback(
    (itemId: string, variantId?: string, addonIds: string[] = []) => {
      const key = lineKey(itemId, variantId, addonIds);
      setSelection((prev) => ({
        ...prev,
        [key]: {
          itemId,
          variantId,
          addonIds: [...addonIds].sort(),
          quantity: (prev[key]?.quantity ?? 0) + 1,
        },
      }));
    },
    [],
  );

  const incrementLine = useCallback((key: string) => {
    setSelection((prev) => {
      const entry = prev[key];
      if (!entry) return prev;
      return { ...prev, [key]: { ...entry, quantity: entry.quantity + 1 } };
    });
  }, []);

  const decrementLine = useCallback((key: string) => {
    setSelection((prev) => {
      const entry = prev[key];
      if (!entry) return prev;
      const next = { ...prev };
      if (entry.quantity <= 1) {
        delete next[key];
      } else {
        next[key] = { ...entry, quantity: entry.quantity - 1 };
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelection({});
    setIsSelectionOpen(false);
  }, []);

  /** Puts removed lines back, on top of whatever is in the basket now. */
  const restoreLines = useCallback((lines: SelectionLine[]) => {
    setSelection((prev) => {
      const next = { ...prev };
      for (const line of lines) {
        next[line.key] = {
          itemId: line.item.id,
          variantId: line.variant?.id,
          addonIds: line.addons.map((a) => a.id).sort(),
          quantity: (next[line.key]?.quantity ?? 0) + line.quantity,
        };
      }
      return next;
    });
  }, []);

  return {
    theme,
    setTheme,
    view,
    setView,
    dietFilter,
    setDietFilter,
    searchQuery,
    setSearchQuery,
    filteredCategories,
    quantityByItem,
    selectionLines,
    selectionCount,
    selectionTotal,
    addItem,
    incrementLine,
    decrementLine,
    clearSelection,
    restoreLines,
    isSelectionOpen,
    setIsSelectionOpen,
  };
}
