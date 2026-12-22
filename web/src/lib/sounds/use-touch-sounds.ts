"use client";

import { useEffect } from "react";
import { menuSounds, soundsStarted, type Touch } from "@/lib/sounds/menu-sounds";

/** Everything a person can press. */
const PRESSABLE =
  'button, a[href], input, textarea, summary, [role="option"], [role="combobox"], [role="menuitem"]';

/**
 * A soft touch sound for every press that has no sound of its own.
 * Put `data-touch="open"` or `"close"` on a control that opens or closes
 * something, and it sounds like it.
 */
export function useTouchSounds(): void {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!event.isTrusted) return; // not a person's press
      const el = (event.target as Element | null)?.closest?.(PRESSABLE);
      if (!el || el.matches(':disabled, [aria-disabled="true"]')) return;
      const kind = (el.getAttribute("data-touch") as Touch | null) ?? "tap";
      const before = soundsStarted();
      // Let the press do its thing first: "add" and "remove" bring their own.
      window.setTimeout(() => {
        if (soundsStarted() === before) menuSounds.touch(kind);
      }, 0);
    }
    // Capture on window: runs before the app reacts, wherever the press lands.
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}
