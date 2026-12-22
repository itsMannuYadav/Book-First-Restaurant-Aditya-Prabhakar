"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Matches mm-sheet-down in motion.css. */
const EXIT_MS = 220;

/**
 * Lets a window slide away before it is removed. Put `mm-leaving` on its
 * outer element while `leaving`, and close it with `close`.
 */
export function useExit(onClose: () => void) {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      latest.current();
      return;
    }
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      setLeaving(false);
      latest.current();
    }, EXIT_MS);
  }, []);

  return { leaving, close };
}
