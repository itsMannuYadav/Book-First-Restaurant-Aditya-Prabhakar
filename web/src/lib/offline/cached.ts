import { isOnline } from "@/lib/offline/connection";
import { kvGet, kvSet } from "@/lib/offline/db";

/** Wait this long for fresh data before showing the copy on this device. */
const WAIT_MS = 2_000;

/**
 * Loads something and keeps a copy on this device. If loading fails or drags
 * on, `apply` gets the copy; fresh data still replaces it when it arrives.
 * Rejects only when there is neither. `stale` stops late answers. With
 * `freshOnly` (reading back something just saved) the old copy is never shown.
 */
export async function loadWithCopy<T>(
  key: string,
  load: () => Promise<T>,
  apply: (value: T) => void,
  { stale = () => false, freshOnly = false }: { stale?: () => boolean; freshOnly?: boolean } = {},
): Promise<void> {
  let settled = false;
  const showCopy = async () => {
    const copy = await kvGet<{ value: T }>(key);
    if (copy && !settled && !stale()) apply(copy.value);
    return Boolean(copy);
  };
  const fresh = load().then((value) => {
    settled = true;
    if (stale()) return;
    apply(value);
    void kvSet(key, { value });
  });
  if (freshOnly) return fresh;
  const wait = navigator.onLine && isOnline() ? WAIT_MS : 0;
  let timer = 0;
  const waited = new Promise<"waited">((resolve) => {
    timer = window.setTimeout(() => resolve("waited"), wait);
  });
  try {
    if ((await Promise.race([fresh, waited])) === "waited" && (await showCopy())) {
      fresh.catch(() => {});
      return;
    }
    await fresh;
  } catch (err) {
    if (!(await showCopy())) throw err;
  } finally {
    window.clearTimeout(timer);
  }
}
