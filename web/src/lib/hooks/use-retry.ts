import { useEffect, useRef } from "react";

const FIRST_MS = 3_000;
const LONGEST_MS = 30_000;

export const retryDelay = (attempt: number) => Math.min(FIRST_MS * 2 ** attempt, LONGEST_MS);

/**
 * While `failed`, keeps trying again: soon at first, then twice a minute, and
 * at once when the internet or the person comes back. Nobody should have to
 * refresh the page because one request got lost.
 */
export function useRetry(failed: boolean, run: () => Promise<void>): void {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  }, [run]);

  useEffect(() => {
    if (!failed) return;
    let attempt = 0;
    let timer = 0;
    let running = false;
    let stopped = false;
    const go = async () => {
      if (running || stopped) return;
      running = true;
      window.clearTimeout(timer);
      try {
        await latest.current();
      } finally {
        running = false;
        plan();
      }
    };
    const plan = () => {
      if (!stopped) timer = window.setTimeout(() => void go(), retryDelay(attempt++));
    };
    const back = () => {
      if (!document.hidden) void go();
    };
    plan();
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [failed]);
}
