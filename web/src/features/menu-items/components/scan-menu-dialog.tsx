"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Camera, Check, FileUp, Loader2, RotateCcw, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MAX_SCAN_PAGES,
  categoryForSection,
  iconForSection,
  isPrice,
  rowReady,
  rowToItem,
  toScanRows,
  type ScanResult,
  type ScanRow,
} from "@/lib/menu/scan";
import { prepareScanFile } from "@/features/menu-items/lib/prepare-scan-file";
import { shownPhoto } from "@/lib/menu/dish-photos";
import { usePlatform } from "@/lib/platform/use-platform";
import { ownerFetch } from "@/lib/owner/api-client";
import { createCategory } from "@/lib/supabase/categories";
import { createMenuItems } from "@/lib/supabase/menu-items";
import { getErrorMessage } from "@/lib/supabase/errors";
import type { Category, MenuItemRecord, Restaurant } from "@/types";
import { cn } from "@/lib/utils";
import { t, tMessage } from "@/lib/i18n/owner";

type Page = {
  id: string;
  file: File;
  preview: string;
  state: "waiting" | "reading" | "done" | "failed";
  error?: string;
  result?: ScanResult;
};

/**
 * Photo of a printed menu → dishes to check → saved. Nothing reaches the
 * menu until the owner has seen it: unread prices are left blank for them.
 */
export function ScanMenuDialog({
  restaurant,
  categories,
  items,
  onAdded,
  onClose,
}: {
  restaurant: Restaurant;
  categories: Category[];
  items: MenuItemRecord[];
  onAdded: () => Promise<void>;
  onClose: () => void;
}) {
  const platform = usePlatform();
  const cameraRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const [pages, setPages] = useState<Page[]>([]);
  const [rows, setRows] = useState<ScanRow[] | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);

  function addFiles(list: FileList | null) {
    const files = Array.from(list ?? []);
    const room = MAX_SCAN_PAGES - pages.length;
    if (files.length > room) toast.error(t("Up to {n} pages at a time.", { n: MAX_SCAN_PAGES }));
    setPages((prev) => [
      ...prev,
      ...files.slice(0, room).map((file) => ({
        id: crypto.randomUUID(),
        file,
        preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : "",
        state: "waiting" as const,
      })),
    ]);
  }

  function removePage(page: Page) {
    if (page.preview) URL.revokeObjectURL(page.preview);
    setPages((prev) => prev.filter((p) => p.id !== page.id));
  }

  function close() {
    if (saving) return;
    cancelled.current = true;
    for (const page of pages) if (page.preview) URL.revokeObjectURL(page.preview);
    onClose();
  }

  async function readPage(page: Page): Promise<Page> {
    try {
      const body = await prepareScanFile(page.file);
      const result = await ownerFetch<ScanResult>("/api/owner/scan-menu", {
        method: "POST",
        body: JSON.stringify(body),
      });
      return { ...page, state: "done", result, error: undefined };
    } catch (err) {
      return { ...page, state: "failed", error: tMessage(err instanceof Error ? err.message : undefined, "Something went wrong. Please try again.") };
    }
  }

  /** Reads what hasn't been read yet, two pages at a time, keeping page order. */
  async function readAll() {
    setReading(true);
    let current = pages;
    const queue = current.filter((p) => p.state !== "done");
    const update = (next: Page) => {
      current = current.map((p) => (p.id === next.id ? next : p));
      if (!cancelled.current) setPages(current);
    };
    const worker = async () => {
      for (let page = queue.shift(); page && !cancelled.current; page = queue.shift()) {
        update({ ...page, state: "reading", error: undefined });
        update(await readPage(page));
      }
    };
    await Promise.all([worker(), worker()]);
    if (cancelled.current) return;
    setReading(false);
    if (current.every((p) => p.state === "done")) review(current);
  }

  function review(from: Page[]) {
    setRows(
      toScanRows(
        from.flatMap((p) => (p.result ? [p.result] : [])),
        items.map((item) => item.name),
        platform,
      ),
    );
  }

  const patch = (key: string, change: Partial<ScanRow>) =>
    setRows((prev) => prev?.map((row) => (row.key === key ? { ...row, ...change } : row)) ?? null);

  const picked = rows?.filter((row) => row.selected) ?? [];
  const notReady = picked.filter((row) => !rowReady(row));

  async function save() {
    if (!picked.length || notReady.length) return;
    setSaving(true);
    try {
      const known = [...categories];
      const inputs = [];
      for (const section of new Set(picked.map((row) => row.section))) {
        let category = categoryForSection(section, known);
        if (!category) {
          category = await createCategory(
            restaurant.id,
            { name: section, icon: iconForSection(section), description: "", isVisible: true },
            known.length,
          );
          known.push(category);
        }
        for (const row of picked) if (row.section === section) inputs.push(rowToItem(row, category.id));
      }
      await createMenuItems(restaurant.id, inputs, items.length);
      toast.success(inputs.length === 1 ? t("1 dish added") : t("{n} dishes added", { n: inputs.length }));
      await onAdded();
      for (const page of pages) if (page.preview) URL.revokeObjectURL(page.preview);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setSaving(false);
      // New sections may already exist: load them so a retry reuses them.
      await onAdded();
    }
  }

  const done = pages.filter((p) => p.state === "done").length;
  const failed = pages.filter((p) => p.state === "failed").length;
  const sections = [...new Set(rows?.map((row) => row.section) ?? [])];

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border p-4 sm:p-5">
          <DialogTitle>{rows ? t("Check your dishes") : t("Scan your printed menu")}</DialogTitle>
          <DialogDescription>
            {rows
              ? t("We typed these from your menu. Fix anything that looks off. Nothing is on your menu yet.")
              : t("Take a photo of each page. We’ll read the dishes, prices and veg marks, and you check them before they go live.")}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {rows ? (
            <div className="space-y-6">
              {sections.map((section) => (
                <section key={section} aria-label={section}>
                  <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 font-heading text-lg font-semibold">
                    {section}
                    <span className="font-sans text-xs font-normal text-muted-foreground">
                      {categoryForSection(section, categories)
                        ? t("Goes into your “{name}” section", { name: categoryForSection(section, categories)!.name })
                        : t("New section")}
                    </span>
                  </h3>
                  <ul className="space-y-2">
                    {rows
                      .filter((row) => row.section === section)
                      .map((row) => (
                        <ReviewRow key={row.key} row={row} currency={restaurant.currency} onChange={(change) => patch(row.key, change)} />
                      ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <>
              {pages.length ? (
                <ul className="mb-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {pages.map((page, i) => (
                    <li key={page.id} className="min-w-0">
                      <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-border bg-muted">
                        {page.preview ? (
                          // eslint-disable-next-line @next/next/no-img-element -- local preview
                          <img src={page.preview} alt={t("Page {n}", { n: i + 1 })} className="size-full object-cover" />
                        ) : (
                          <span className="grid size-full place-items-center text-sm font-semibold text-muted-foreground">PDF</span>
                        )}
                        {page.state === "reading" ? (
                          <span className="absolute inset-0 grid place-items-center bg-black/45 text-white">
                            <Loader2 className="size-7 animate-spin" aria-label={t("Reading…")} />
                          </span>
                        ) : page.state === "done" ? (
                          <span className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-emerald-600 text-white">
                            <Check className="size-4" strokeWidth={3} aria-label={t("Done")} />
                          </span>
                        ) : null}
                        {!reading ? (
                          <button
                            type="button"
                            onClick={() => removePage(page)}
                            aria-label={t("Remove page {n}", { n: i + 1 })}
                            className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-black/60 text-white"
                          >
                            <X className="size-4" />
                          </button>
                        ) : null}
                      </div>
                      {page.error ? <p className="mt-1 text-xs text-red-700">{page.error}</p> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {reading ? (
                <p className="py-3 text-center text-sm text-muted-foreground" role="status">
                  {t("Reading your menu… {done} of {n} pages done. A full page takes about a minute.", { done, n: pages.length })}
                </p>
              ) : pages.length < MAX_SCAN_PAGES ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => cameraRef.current?.click()}
                    className="flex items-center gap-3 rounded-2xl border border-dashed border-foreground/25 bg-card p-5 text-left font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30"
                  >
                    <Camera className="size-6 shrink-0" aria-hidden />
                    {pages.length ? t("Take a photo of the next page") : t("Take a photo")}
                  </button>
                  <button
                    type="button"
                    onClick={() => filesRef.current?.click()}
                    className="flex items-center gap-3 rounded-2xl border border-dashed border-foreground/25 bg-card p-5 text-left font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30"
                  >
                    <FileUp className="size-6 shrink-0" aria-hidden />
                    {t("Choose photos or a PDF")}
                  </button>
                </div>
              ) : null}
              {!pages.length ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  {t("Best results: one page per photo, straight on, in good light, no glare.")}
                </p>
              ) : null}
            </>
          )}
        </div>

        <DialogFooter className="m-0 flex-row items-center justify-between gap-3 border-t border-border p-4 sm:p-5">
          {rows ? (
            <>
              <p className={cn("text-xs", notReady.length ? "font-semibold text-red-700" : "text-muted-foreground")} role="status">
                {notReady.length
                  ? notReady.length === 1
                    ? t("1 dish needs a price. Add it, or untick the dish.")
                    : t("{n} dishes need a price. Add them, or untick those dishes.", { n: notReady.length })
                  : t("{n} picked", { n: picked.length })}
              </p>
              <div className="flex shrink-0 gap-2">
                <Button variant="ghost" disabled={saving} onClick={() => setRows(null)}>
                  {t("Back")}
                </Button>
                <Button disabled={!picked.length || notReady.length > 0 || saving} onClick={() => void save()}>
                  {saving ? t("Adding…") : t("Add {n} dishes", { n: picked.length })}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>
                {t("Cancel")}
              </Button>
              <div className="flex gap-2">
                {!reading && failed > 0 && done > 0 ? (
                  <Button variant="outline" onClick={() => review(pages)}>
                    {t("Continue without failed pages")}
                  </Button>
                ) : null}
                <Button
                  disabled={!pages.length || reading}
                  onClick={() => (done === pages.length ? review(pages) : void readAll())}
                >
                  {failed ? <RotateCcw className="size-4" aria-hidden /> : null}
                  {reading ? t("Reading…") : failed ? t("Try again") : t("Read my menu")}
                </Button>
              </div>
            </>
          )}
        </DialogFooter>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={filesRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ReviewRow({
  row,
  currency,
  onChange,
}: {
  row: ScanRow;
  currency: string;
  onChange: (change: Partial<ScanRow>) => void;
}) {
  const photo = shownPhoto(row.imageUrl, usePlatform());
  const labels = row.portions.length ? row.portions : [t("Price")];
  return (
    <li className={cn("flex gap-3 rounded-2xl border border-border bg-card p-3", !row.selected && "opacity-60")}>
      <button
        type="button"
        role="checkbox"
        aria-checked={row.selected}
        aria-label={row.name}
        onClick={() => onChange({ selected: !row.selected })}
        className="-m-2 grid size-11 shrink-0 place-items-center rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        <span
          className={cn(
            "grid size-5 place-items-center rounded-md border",
            row.selected ? "border-primary bg-primary text-white" : "border-foreground/30 bg-white",
          )}
        >
          {row.selected ? <Check className="size-3.5" strokeWidth={3} /> : null}
        </span>
      </button>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static photo
        <img src={photo} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover max-sm:hidden" />
      ) : null}
      <div className="min-w-0 flex-1 space-y-2">
        <Input value={row.name} maxLength={120} aria-label={t("Dish name")} onChange={(e) => onChange({ name: e.target.value })} className="h-10 font-semibold" />
        <div className="flex flex-wrap items-center gap-2">
          {labels.map((label, i) => (
            <label key={`${label}-${i}`} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {row.portions.length ? label : null}
              <span className="relative">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm" aria-hidden>
                  {currency}
                </span>
                <Input
                  inputMode="decimal"
                  value={row.prices[i] ?? ""}
                  aria-label={`${row.name}: ${label}`}
                  aria-invalid={row.selected && !isPrice(row.prices[i] ?? "")}
                  onChange={(e) =>
                    onChange({ prices: row.prices.map((p, j) => (j === i ? e.target.value.replace(/[^\d.]/g, "") : p)) })
                  }
                  className="h-10 w-24 pl-7"
                />
              </span>
            </label>
          ))}
          <span role="group" aria-label={t("Veg or non-veg")} className="flex overflow-hidden rounded-xl border border-input text-xs font-semibold">
            {(["veg", "non-veg"] as const).map((diet) => (
              <button
                key={diet}
                type="button"
                aria-pressed={row.diet === diet}
                onClick={() => onChange({ diet: row.diet === diet ? "" : diet })}
                className={cn(
                  "h-10 px-3",
                  row.diet !== diet
                    ? "text-muted-foreground"
                    : diet === "veg"
                      ? "bg-emerald-50 text-emerald-900"
                      : "bg-red-50 text-red-900",
                )}
              >
                {diet === "veg" ? t("Veg") : t("Non-veg")}
              </button>
            ))}
          </span>
        </div>
        {row.duplicate ? (
          <p className="text-xs text-muted-foreground">{t("Already on your menu. Tick it to add it again.")}</p>
        ) : row.unsure ? (
          <p className="flex items-center gap-1 text-xs font-medium text-amber-800">
            <AlertTriangle className="size-3.5" aria-hidden />
            {t("Hard to read. Please double-check this one.")}
          </p>
        ) : null}
      </div>
    </li>
  );
}
