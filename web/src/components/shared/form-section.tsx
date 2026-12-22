"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

const cardClass = "rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(28,25,23,0.05)]";

function Heading({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand-ink">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-heading text-lg leading-tight font-semibold text-foreground">
          {title}
        </span>
        {hint ? <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span> : null}
      </span>
    </>
  );
}

/** The arrow of anything that folds, with a word so nobody has to guess. */
export function FoldMark({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden
      className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand-tint px-3 text-xs font-semibold text-brand-ink"
    >
      {open ? t("Close") : t("Open")}
      <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
    </span>
  );
}

/** One topic of a form, always open: for what every owner should fill in. */
export function FormSection({
  icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(cardClass, "p-5 sm:p-6")}>
      <h2 className="flex items-center gap-3.5">
        <Heading icon={icon} title={title} hint={hint} />
      </h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/**
 * One topic of a form that starts folded: optional extras stay out of the way
 * until wanted. `forceOpen` keeps it open while something inside needs fixing.
 */
export function FoldSection({
  icon,
  title,
  hint,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: React.ReactNode;
}) {
  const [opened, setOpened] = useState(defaultOpen);
  const open = opened || forceOpen;
  const bodyId = useId();
  return (
    <section className={cardClass}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpened(!open)}
          className="flex w-full items-center gap-3.5 rounded-2xl p-5 outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/30 sm:px-6"
        >
          <Heading icon={icon} title={title} hint={hint} />
          <FoldMark open={open} />
        </button>
      </h2>
      <div id={bodyId} hidden={!open} className="px-5 pt-1 pb-6 sm:px-6">
        <div className="grid gap-5 sm:grid-cols-2">{children}</div>
      </div>
    </section>
  );
}
