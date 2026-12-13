"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Slide-in navigation panel for phones and tablets. It is fixed to the
 * screen, so it opens where the user is — not at the top of a page they
 * have already scrolled past.
 */
export function MobileDrawer({
  open,
  onClose,
  title,
  closeLabel = "Close menu",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  closeLabel?: string;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    // Leaving the phone layout (rotating a tablet, resizing) closes it.
    const wide = window.matchMedia("(min-width: 1024px)");
    function onWide(event: MediaQueryListEvent) {
      if (event.matches) onClose();
    }
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      previous?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 lg:hidden",
        open ? "pointer-events-auto" : "pointer-events-none",
      )}
      aria-hidden={!open}
      inert={!open}
    >
      <div
        className={cn(
          "absolute inset-0 bg-[#14110e]/40 backdrop-blur-[2px] transition-opacity duration-300",
          open ? "opacity-100" : "opacity-0",
        )}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn(
          "absolute inset-y-0 right-0 flex w-[min(20rem,86vw)] flex-col bg-[#faf7f1] shadow-[-20px_0_60px_-20px_rgba(20,17,14,0.45)] outline-none transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#14110e]/8 px-4">
          <div className="font-[family-name:var(--font-serif-display)] text-lg font-bold text-[#14110e]">
            {title}
          </div>
          <button
            type="button"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
            onClick={onClose}
            aria-label={closeLabel}
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          {children}
        </div>
      </div>
    </div>
  );
}
