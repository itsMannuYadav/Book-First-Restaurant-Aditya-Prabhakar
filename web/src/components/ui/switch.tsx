"use client";

import { cn } from "@/lib/utils";

/** On/off switch. Pair it with a visible label, or pass `aria-label`. */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  className,
  ...aria
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-45",
        checked ? "bg-emerald-600" : "bg-foreground/20",
        className,
      )}
      {...aria}
    >
      <span
        aria-hidden
        className={cn(
          "size-5.5 rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-[1.4rem]" : "translate-x-[0.2rem]",
        )}
      />
    </button>
  );
}

/** A full-width row: what the switch does on the left, the switch on the right. */
export function SwitchRow({
  id,
  title,
  hint,
  className,
  ...props
}: {
  id: string;
  title: string;
  hint?: React.ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-semibold text-foreground">
          {title}
        </label>
        {hint ? (
          <p id={`${id}-hint`} className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
      <Switch id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
    </div>
  );
}
