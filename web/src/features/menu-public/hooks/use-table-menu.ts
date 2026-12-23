"use client";

import { useEffect, useMemo, useState } from "react";
import { localizeMenu } from "@/lib/i18n/content";
import { dishAt, extraOf } from "@/lib/menu/areas";
import type { PublicMenuData } from "@/types";

/** The menu in the guest's language, at the prices of the table they sit at. */
export function useTableMenu(source: PublicMenuData, lang: Parameters<typeof localizeMenu>[1]) {
  const [tableId, setTableId] = useState("");
  const tables = source.restaurant.tables;
  // A table's own QR code links with ?table=<id>.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("table");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the link once on the client
    if (id && tables?.some((x) => x.id === id)) setTableId(id);
  }, [tables]);
  const menu = useMemo(() => {
    const own = localizeMenu(source, lang);
    const extra = extraOf(source.restaurant.tables?.find((x) => x.id === tableId));
    if (!extra) return own;
    return { ...own, categories: own.categories.map((c) => ({ ...c, items: c.items.map((item) => dishAt(item, extra)) })) };
  }, [source, lang, tableId]);
  return { menu, table: tables?.find((x) => x.id === tableId), setTableId };
}
