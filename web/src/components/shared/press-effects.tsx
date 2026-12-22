"use client";

import { useEffect } from "react";

const PRESSABLE =
  'button, a[href], summary, [role="option"], [role="menuitem"], [role="combobox"], label:has(input[type="radio"], input[type="checkbox"])';

/**
 * Shows every press, everywhere: light spreads from under the finger and the
 * control springs back. (The squeeze while held is `:active` in motion.css.)
 *
 * The light is drawn over the page, not inside the button, so it is still
 * seen when the press closes the window or leaves the page.
 */
export function PressEffects() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let last: { el: Element; at: number } | null = null;

    function onClick(event: MouseEvent) {
      if (!event.isTrusted || reduced.matches) return;
      const el = (event.target as Element | null)?.closest?.<HTMLElement>(PRESSABLE);
      if (!el || el.matches(':disabled, [aria-disabled="true"]')) return;
      // A tap on a label also clicks its checkbox: one press, one effect.
      if (last?.el === el && event.timeStamp - last.at < 60) return;
      last = { el, at: event.timeStamp };

      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      // Not for links inside a sentence, nor the dark area around a window.
      if (style.display === "inline" || box.width * box.height > innerWidth * innerHeight * 0.5) return;

      const byKeyboard = event.detail === 0;
      const x = byKeyboard ? box.width / 2 : event.clientX - box.left;
      const y = byKeyboard ? box.height / 2 : event.clientY - box.top;
      const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));

      const clip = document.createElement("div");
      clip.setAttribute("aria-hidden", "true");
      Object.assign(clip.style, {
        position: "fixed",
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        borderRadius: style.borderRadius,
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: "2147483000",
      });
      const light = document.createElement("div");
      Object.assign(light.style, {
        position: "absolute",
        left: `${x - reach}px`,
        top: `${y - reach}px`,
        width: `${reach * 2}px`,
        height: `${reach * 2}px`,
        borderRadius: "50%",
        background: style.color,
      });
      clip.append(light);
      document.body.append(clip);
      light.animate(
        [
          { transform: "scale(0.15)", opacity: 0.45 },
          { transform: "scale(1)", opacity: 0.28, offset: 0.55 },
          { transform: "scale(1)", opacity: 0 },
        ],
        { duration: 440, easing: "ease-out" },
      ).onfinish = () => clip.remove();

      // Wide rows move less, so every control seems to give by the same amount.
      const give = Math.min(0.12, 10 / Math.max(box.width, 1));
      el.animate([{ scale: 1 - give }, { scale: 1 + give / 2, offset: 0.55 }, { scale: 1 }], {
        duration: 280,
        easing: "ease-out",
      });
    }

    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
