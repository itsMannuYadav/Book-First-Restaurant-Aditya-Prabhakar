"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import type { PublicMenuTable } from "@/types";
import { whatsappLink } from "@/lib/menu/whatsapp";
import { cn } from "@/lib/utils";
import type { Translate } from "@/lib/i18n/ui-strings";

interface WhatsAppButtonProps {
  /** Digits with country code. */
  number?: string;
  restaurantName: string;
  tables?: PublicMenuTable[];
  /** Sit above the order bar when it is showing. */
  raised: boolean;
  /** Sample menu: explain the button instead of opening a stranger's chat. */
  isDemo: boolean;
  t: Translate;
}

function tableFromUrl(tables: PublicMenuTable[] | undefined): string | undefined {
  const id = new URLSearchParams(window.location.search).get("table");
  return id ? tables?.find((tbl) => tbl.id === id)?.label : undefined;
}

/** Floating click-to-chat button. Opens the guest's own WhatsApp; no API. */
export function WhatsAppButton({
  number,
  restaurantName,
  tables,
  raised,
  isDemo,
  t,
}: WhatsAppButtonProps) {
  const [demoNote, setDemoNote] = useState(false);

  useEffect(() => {
    if (!demoNote) return;
    const timer = window.setTimeout(() => setDemoNote(false), 4000);
    return () => window.clearTimeout(timer);
  }, [demoNote]);

  if (!number && !isDemo) return null;

  const className = cn(
    "fixed right-4 z-40 flex h-12 min-w-12 items-center justify-center gap-2 rounded-full bg-[#1A7F4B] px-3.5 text-[0.9rem] font-semibold text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition-[bottom,background-color] duration-300 hover:bg-[#146B3F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-6",
    raised ? "bottom-[6.25rem]" : "bottom-5",
  );
  const content = (
    <>
      <MessageCircle className="size-5 fill-white/15" aria-hidden />
      <span className="sr-only sm:not-sr-only">{t("whatsappChat")}</span>
    </>
  );

  if (isDemo || !number) {
    return (
      <>
        {demoNote ? (
          <p
            role="status"
            className={cn(
              "fixed right-4 z-40 max-w-[15rem] rounded-2xl bg-[var(--menu-surface)] px-4 py-2.5 text-sm text-[var(--menu-text)] shadow-lg sm:right-6",
              raised ? "bottom-[10rem]" : "bottom-[4.5rem]",
            )}
          >
            On your menu, this opens a WhatsApp chat with you.
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setDemoNote(true)}
          className={className}
          aria-label={t("whatsappChat")}
        >
          {content}
        </button>
      </>
    );
  }

  const baseHref = whatsappLink(
    number,
    t("whatsappMessage", { name: restaurantName }),
  );

  return (
    <a
      href={baseHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("whatsappChat")}
      className={className}
      onClick={(e) => {
        // Mention the table from a table QR, read at tap time.
        const table = tableFromUrl(tables);
        if (table) {
          e.currentTarget.href = whatsappLink(
            number,
            t("whatsappMessageTable", { name: restaurantName, table }),
          );
        }
      }}
    >
      {content}
    </a>
  );
}
