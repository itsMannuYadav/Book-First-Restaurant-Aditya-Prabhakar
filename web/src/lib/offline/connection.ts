import { useSyncExternalStore } from "react";

/**
 * Whether our server can really be reached. `navigator.onLine` only knows about
 * the Wi-Fi, which often stays connected while the internet behind it is down,
 * so failed requests and a small regular check decide.
 */
const DOWN_KEY = "df:offline";

/** A reload in the middle of an outage starts from what was known, not from hope. */
function remembered(): boolean {
  try {
    return window.sessionStorage.getItem(DOWN_KEY) !== "1";
  } catch {
    return true;
  }
}
let online = remembered();
const listeners = new Set<() => void>();

export function isOnline(): boolean {
  return online;
}

export function setOnline(next: boolean): void {
  if (online === next) return;
  online = next;
  try {
    if (next) window.sessionStorage.removeItem(DOWN_KEY);
    else window.sessionStorage.setItem(DOWN_KEY, "1");
  } catch {
    // Only makes the next reload a little slower.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function onConnection(changed: (online: boolean) => void): () => void {
  const stop = subscribe(() => changed(online));
  return () => void stop();
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true);
}

export class OfflineError extends Error {
  constructor() {
    super("Network error. Check your connection and try again.");
    this.name = "OfflineError";
  }
}

/** The request never got an answer, as opposed to being answered with "no". */
export function isOfflineError(err: unknown): boolean {
  if (err instanceof OfflineError) return true;
  if (!err || typeof err !== "object") return false;
  const { name, message, status } = err as { name?: string; message?: string; status?: number };
  if (status === 502 || status === 504) return true;
  if (name === "AbortError" || name === "TimeoutError" || name === "AuthRetryableFetchError") return true;
  // Chrome, Firefox and Safari each word it differently; Supabase passes it on.
  return /^(AbortError|TimeoutError)|failed to fetch|networkerror|load failed|network connection was lost|internet connection appears/i.test(message ?? "");
}

/** Long enough for slow 3G, short enough for a queue at the counter. */
const PATIENCE_MS = 8_000;

/**
 * Runs a request. No answer in time becomes an OfflineError, and is remembered.
 * `signal` cancels it then: unanswered requests hold on to the browser's few
 * connections and would keep it from noticing that the internet is back.
 */
export async function reach<T>(request: (signal: AbortSignal) => Promise<T>, ms = PATIENCE_MS): Promise<T> {
  const giveUp = new AbortController();
  let timer = 0;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      reject(new OfflineError());
      giveUp.abort();
    }, ms);
  });
  try {
    const result = await Promise.race([request(giveUp.signal), timeout]);
    setOnline(true);
    return result;
  } catch (err) {
    if (!isOfflineError(err)) throw err;
    setOnline(false);
    throw new OfflineError();
  } finally {
    window.clearTimeout(timer);
  }
}

/** Asks our own server for something tiny. */
export async function checkConnection(): Promise<boolean> {
  try {
    await reach(async (signal) => {
      const response = await fetch(`/sw.js?ping=${Date.now()}`, { method: "HEAD", cache: "no-store", signal });
      if (response.status >= 500) throw new OfflineError();
    }, 5_000);
    return true;
  } catch {
    return false;
  }
}
