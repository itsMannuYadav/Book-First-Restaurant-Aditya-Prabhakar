"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type AppSelectOption = {
  value: string;
  label: React.ReactNode;
  /** Plain text for the trigger when `label` is not a string. */
  text?: string;
  disabled?: boolean;
  lang?: string;
};

type AppSelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly AppSelectOption[];
  /** Shown when `value` matches no option (e.g. ""). */
  placeholder?: React.ReactNode;
  /**
   * "owner" for the dashboard, "menu" for the guest menu, which takes its
   * colours from the menu theme around it.
   */
  tone?: "owner" | "menu";
  size?: "sm" | "md";
  id?: string;
  disabled?: boolean;
  className?: string;
  popupClassName?: string;
  /** Rendered before the value inside the trigger (e.g. an icon). */
  leading?: React.ReactNode;
  "aria-label"?: string;
};

/**
 * A styled replacement for <select>: a tidy popup list with a check on the
 * chosen option, instead of each browser's own grey list.
 */
export function AppSelect({
  value,
  onValueChange,
  options,
  placeholder,
  tone = "owner",
  size = "md",
  id,
  disabled,
  className,
  popupClassName,
  leading,
  "aria-label": ariaLabel,
}: AppSelectProps) {
  // The guest menu's colours are CSS variables set on `.menu-shell`; the
  // popup is portalled to <body>, so it copies the theme onto itself.
  const [menuLook, setMenuLook] = React.useState<{ theme?: string; occasion?: string; mode?: string }>({});
  const triggerNode = React.useRef<HTMLButtonElement | null>(null);
  const readMenuTheme = React.useCallback(() => {
    const node = triggerNode.current;
    if (!node || tone !== "menu") return;
    const shell = node.closest<HTMLElement>(".menu-shell");
    const { menuTheme: theme, occasion, menuMode: mode } = shell?.dataset ?? {};
    setMenuLook((prev) =>
      prev.theme === theme && prev.occasion === occasion && prev.mode === mode ? prev : { theme, occasion, mode },
    );
  }, [tone]);
  const triggerRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      triggerNode.current = node;
      readMenuTheme();
    },
    [readMenuTheme],
  );

  const selected = options.find((o) => o.value === value) ?? null;
  const items = options.map((o) => ({
    value: o.value,
    label: o.text ?? o.label,
  }));

  return (
    <SelectPrimitive.Root
      value={selected ? selected.value : null}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
      items={items}
      disabled={disabled}
      // Guests can switch light / dark, so re-read the theme on every open.
      onOpenChange={(open) => {
        if (open) readMenuTheme();
      }}
    >
      <SelectPrimitive.Trigger
        ref={triggerRef}
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "group/select flex w-full min-w-0 items-center gap-2 border text-left text-sm transition-colors outline-none select-none disabled:cursor-not-allowed disabled:opacity-50",
          size === "md"
            ? "h-11 rounded-xl px-3.5"
            : "h-9 rounded-lg px-2.5 text-xs pointer-coarse:h-10 pointer-coarse:text-sm",
          tone === "owner"
            ? "border-field-border bg-field font-medium text-foreground hover:border-brand/60 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-brand/45 data-popup-open:border-foreground/40 data-popup-open:ring-3 data-popup-open:ring-brand/35"
            : "border-[var(--menu-border)] bg-[var(--menu-pill)] text-[var(--menu-text)] hover:border-[var(--menu-accent)] focus-visible:border-[var(--menu-accent)] data-popup-open:border-[var(--menu-accent)]",
          className,
        )}
      >
        {leading}
        <SelectPrimitive.Value
          placeholder={placeholder}
          className={cn(
            "min-w-0 flex-1 truncate",
            tone === "owner"
              ? "data-placeholder:font-normal data-placeholder:text-field-placeholder"
              : "data-placeholder:text-[var(--menu-muted)]",
          )}
        />
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 group-data-popup-open/select:rotate-180",
            tone === "owner" ? "text-muted-foreground" : "text-[var(--menu-muted)]",
          )}
        />
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          alignItemWithTrigger={false}
          className={cn("isolate z-[100]", tone === "menu" && "menu-shell")}
          data-menu-theme={tone === "menu" ? menuLook.theme : undefined}
          data-occasion={tone === "menu" ? menuLook.occasion : undefined}
          data-menu-mode={tone === "menu" ? menuLook.mode : undefined}
        >
          <SelectPrimitive.Popup
            className={cn(
              "max-h-[min(var(--available-height),20rem)] w-(--anchor-width) min-w-44 origin-(--transform-origin) overflow-y-auto overscroll-contain rounded-2xl border p-1.5 transition-[opacity,transform] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
              tone === "owner"
                ? "border-border bg-white text-foreground shadow-[0_18px_50px_-12px_rgba(20,17,14,0.35)]"
                : "border-[var(--menu-border)] bg-[var(--menu-surface)] text-[var(--menu-text)] shadow-[0_18px_50px_-12px_rgba(0,0,0,0.55)]",
              popupClassName,
            )}
          >
            <SelectPrimitive.List>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  lang={option.lang}
                  className={cn(
                    "relative flex cursor-pointer items-center gap-2 rounded-xl py-2 pr-9 pl-3 text-sm outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-40 pointer-coarse:py-3",
                    tone === "owner"
                      ? "data-highlighted:bg-muted data-selected:font-semibold"
                      : "data-highlighted:bg-[var(--menu-pill)] data-selected:font-semibold data-selected:text-[var(--menu-accent)]",
                  )}
                >
                  <SelectPrimitive.ItemText className="min-w-0 flex-1">
                    {option.label}
                  </SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator
                    className={cn(
                      "absolute right-3 flex size-4 items-center justify-center",
                      tone === "owner" ? "text-brand-ink" : "text-[var(--menu-accent)]",
                    )}
                  >
                    <CheckIcon className="size-4" strokeWidth={2.5} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
