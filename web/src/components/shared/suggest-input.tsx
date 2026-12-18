"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface Suggestion {
  key: string;
  label: string;
  /** Small second line: a description, the section it belongs to… */
  detail?: string;
  /** Emoji or short mark shown before the label. */
  lead?: React.ReactNode;
}

/**
 * A text input that offers matches as you type (a combobox). Typing stays
 * free: the owner can ignore the list and keep their own wording.
 */
export function SuggestInput({
  id,
  value,
  onChange,
  suggestions,
  onPick,
  placeholder,
  heading,
  className,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: Suggestion[];
  onPick: (key: string) => void;
  placeholder?: string;
  /** Shown above the list, e.g. "Suggestions". */
  heading?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const show = open && suggestions.length > 0;

  function pick(index: number) {
    const item = suggestions[index];
    if (!item) return;
    onPick(item.key);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        className={className}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        // Let a tap on a suggestion land before the list closes.
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % suggestions.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(active);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {show ? (
        <div className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-border bg-white shadow-[0_18px_50px_-12px_rgba(20,17,14,0.35)]">
          {heading ? (
            <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {heading}
            </p>
          ) : null}
          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto p-1">
            {suggestions.map((item, index) => (
              <li
                key={item.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(index)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-sm pointer-coarse:py-2.5",
                  index === active ? "bg-muted" : "",
                )}
              >
                {item.lead ? (
                  <span className="mt-px shrink-0 text-base leading-none" aria-hidden>
                    {item.lead}
                  </span>
                ) : null}
                <span className="min-w-0">
                  <span className="block font-medium text-foreground">{item.label}</span>
                  {item.detail ? (
                    <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
