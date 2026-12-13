"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { Download, Printer } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import {
  CARD_STYLES,
  renderTableCard,
  type TableCardInput,
} from "@/features/qr/lib/table-card";
import { canPublishRestaurant } from "@/lib/supabase/users";
import { cn } from "@/lib/utils";
import type { MenuThemeId } from "@/types";
import { t } from "@/lib/i18n/owner";
import { tRich } from "@/lib/i18n/owner-rich";

/** QR rendered at print resolution; scaled down only for display. */
const QR_EXPORT_SIZE = 1024;
const GENERAL = "__general__";

type CardTarget = { key: string; label?: string; url: string };

function fontFromClass(className: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.className = className;
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily || fallback;
  probe.remove();
  return family;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.click();
}

export function QrCodePanel() {
  const { profile } = useAuth();
  const { restaurant, loading } = useOwnerRestaurant();
  const qrRefs = useRef(new Map<string, HTMLCanvasElement>());
  const [styleId, setStyleId] = useState<MenuThemeId | null>(null);
  const [targetKey, setTargetKey] = useState(GENERAL);
  const [preview, setPreview] = useState<string | null>(null);
  const [printCards, setPrintCards] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const targets = useMemo((): CardTarget[] => {
    if (!restaurant || !origin) return [];
    const general: CardTarget = {
      key: GENERAL,
      url: `${origin}${ROUTES.publicMenu(restaurant.slug)}`,
    };
    const tables = restaurant.tables
      .filter((t) => t.isActive)
      .map((t) => ({
        key: t.id,
        label: t.label,
        url: `${origin}${ROUTES.publicMenuForTable(restaurant.slug, t.id)}`,
      }));
    return [general, ...tables];
  }, [restaurant, origin]);

  const activeStyle = styleId ?? restaurant?.theme ?? "rustic";
  const target = targets.find((t) => t.key === targetKey) ?? targets[0];
  const menuUrl = targets[0]?.url ?? "";

  const cardInput = useCallback(
    (t: CardTarget): TableCardInput | null => {
      const qr = qrRefs.current.get(t.key);
      if (!qr || !restaurant) return null;
      return {
        qr,
        style: CARD_STYLES[activeStyle],
        restaurantName: restaurant.name,
        tagline: restaurant.tagline,
        ordering: restaurant.orderingEnabled,
        tableLabel: t.label,
        logoUrl: restaurant.logoUrl,
        brandName: BRAND.name,
        serifFont: fontFromClass(
          "font-[family-name:var(--font-serif-display)]",
          "Georgia, serif",
        ),
        sansFont: fontFromClass("font-sans", "system-ui, sans-serif"),
      };
    },
    [restaurant, activeStyle],
  );

  // Live preview whenever style / target changes.
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    const run = async () => {
      await document.fonts?.ready;
      // Let QRCodeCanvas paint its canvas first.
      await new Promise((r) => requestAnimationFrame(r));
      const input = cardInput(target);
      if (!input) return;
      const { dataUrl } = await renderTableCard(input);
      if (!cancelled) setPreview(dataUrl);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [target, cardInput]);

  // Print once the card images are in the DOM, then clean up.
  useEffect(() => {
    if (!printCards) return;
    const done = () => setPrintCards(null);
    window.addEventListener("afterprint", done, { once: true });
    const id = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("afterprint", done);
    };
  }, [printCards]);

  async function downloadCard() {
    if (!target || !restaurant) return;
    const input = cardInput(target);
    if (!input) return toast.error(t("Card is not ready yet. Try again."));
    setBusy(true);
    try {
      const { dataUrl, logoDropped } = await renderTableCard(input);
      const suffix = target.label
        ? target.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        : "menu";
      downloadDataUrl(dataUrl, `${restaurant.slug}-${suffix}-card.png`);
      toast.success(
        logoDropped
          ? t("Card downloaded (your logo couldn’t be added to the image).")
          : t("Card downloaded"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function printAll() {
    const tableTargets = targets.filter((t) => t.key !== GENERAL);
    const list = tableTargets.length ? tableTargets : targets;
    setBusy(true);
    try {
      const cards: string[] = [];
      for (const t of list) {
        const input = cardInput(t);
        if (input) cards.push((await renderTableCard(input)).dataUrl);
      }
      setPrintCards(cards);
    } finally {
      setBusy(false);
    }
  }

  function downloadPlainQr() {
    const source = qrRefs.current.get(GENERAL);
    if (!source || !restaurant) {
      toast.error(t("QR code is not ready yet. Try again in a moment."));
      return;
    }
    downloadDataUrl(
      source.toDataURL("image/png"),
      `${restaurant.slug || "menu"}-qr-code.png`,
    );
    toast.success(t("QR code downloaded"));
  }

  if (loading || !restaurant) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-64" />
      </div>
    );
  }

  const publishAllowed = canPublishRestaurant({
    accountStatus: profile?.accountStatus ?? "active",
    approvalStatus: restaurant.approvalStatus,
  });
  const tableCount = targets.length - 1;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="print:hidden">
        <PageHeader
          eyebrow={t("Share")}
          title={t("QR Code")}
          description={t("Print branded table cards — guests scan and your menu opens instantly.")}
        />

        {!publishAllowed ? (
          <p className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            {tRich("<b>Waiting for approval.</b> You can preview your cards, but please wait until our team approves your account and you publish the menu before printing them.")}
          </p>
        ) : restaurant.status !== "published" ? (
          <p className="mt-6 rounded-2xl border border-[#14110e]/10 bg-white/70 px-4 py-3 text-sm text-[#7a7164]">
            {tRich("Your menu is currently <b>{status}</b>. Set visibility to Published on the Restaurant page so guests can view it.", { status: restaurant.status === "archived" ? t("Archived") : t("Draft") })}
          </p>
        ) : null}

        <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,300px)_1fr]">
          <div className="mx-auto w-full max-w-[300px]">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local data URL
              <img
                src={preview}
                alt={target?.label ? t("Table card preview for {table}", { table: target.label }) : t("Table card preview")}
                className="w-full rounded-2xl shadow-[0_20px_50px_rgba(20,17,14,0.15)]"
              />
            ) : (
              <Skeleton className="aspect-[12/17] w-full rounded-2xl" />
            )}
          </div>

          <div className="space-y-6">
            <fieldset>
              <legend className="text-sm font-medium text-[#14110e]">
                {t("Card style")}
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {(Object.keys(CARD_STYLES) as MenuThemeId[]).map((id) => {
                  const s = CARD_STYLES[id];
                  const active = id === activeStyle;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStyleId(id)}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                        active
                          ? "border-[#14110e] bg-[#14110e] text-[#f4efe6]"
                          : "border-[#14110e]/15 bg-white text-[#14110e] hover:border-[#14110e]/30",
                      )}
                    >
                      <span
                        className="size-4 rounded-full border border-black/10"
                        style={{
                          background: `linear-gradient(135deg, ${s.background} 50%, ${s.accent} 50%)`,
                        }}
                        aria-hidden
                      />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-2">
              <label
                htmlFor="card-target"
                className="text-sm font-medium text-[#14110e]"
              >
                {t("Card for")}
              </label>
              <select
                id="card-target"
                value={target?.key ?? GENERAL}
                onChange={(e) => setTargetKey(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#14110e]/15 bg-white px-3 text-sm"
              >
                <option value={GENERAL}>{t("Any table (counter, window, flyers)")}</option>
                {targets
                  .filter((t) => t.key !== GENERAL)
                  .map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
              </select>
              <p className="text-xs text-[#7a7164]">
                {tableCount > 0
                  ? t("Table cards pre-select the table when guests order.")
                  : t("Add tables on the Restaurant page to print one card per table.")}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void downloadCard()}
                disabled={busy || !preview}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "gap-2 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                )}
              >
                <Download className="size-4" aria-hidden />
                {t("Download card")}
              </button>
              <button
                type="button"
                onClick={() => void printAll()}
                disabled={busy || !preview}
                className={cn(buttonVariants({ size: "lg", variant: "outline" }), "gap-2")}
              >
                <Printer className="size-4" aria-hidden />
                {tableCount > 0 ? t("Print all {n} table cards", { n: tableCount }) : t("Print card")}
              </button>
            </div>

            <div className="border-t border-[#14110e]/8 pt-5">
              <p className="text-sm font-medium text-[#14110e]">{t("Menu link")}</p>
              <p className="mt-1 break-all text-sm text-[#7a7164]">{menuUrl}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  onClick={async () => {
                    await navigator.clipboard.writeText(menuUrl);
                    toast.success(t("Link copied"));
                  }}
                >
                  {t("Copy link")}
                </button>
                <button
                  type="button"
                  onClick={downloadPlainQr}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  {t("Download plain QR")}
                </button>
                <Link
                  href={ROUTES.publicMenu(restaurant.slug)}
                  target="_blank"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  {t("Open menu")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Print-resolution QR sources, one per target. Never shown. */}
      <div hidden aria-hidden>
        {targets.map((t) => (
          <QRCodeCanvas
            key={t.key}
            value={t.url}
            size={QR_EXPORT_SIZE}
            level="M"
            marginSize={2}
            ref={(node) => {
              if (node) qrRefs.current.set(t.key, node);
              else qrRefs.current.delete(t.key);
            }}
          />
        ))}
      </div>

      {printCards ? (
        <div className="df-print-cards hidden print:block">
          {printCards.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- local data URL
            <img key={i} src={src} alt="" />
          ))}
        </div>
      ) : null}
    </div>
  );
}
