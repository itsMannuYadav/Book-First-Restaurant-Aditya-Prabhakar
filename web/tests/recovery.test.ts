import { afterEach, describe, expect, it, vi } from "vitest";
import { retryDelay } from "@/lib/hooks/use-retry";
import { loadWithCopy } from "@/lib/offline/cached";
import { isStaleFiles, reloadForNewFiles } from "@/lib/stale-files";
import { asksAsStranger } from "@/lib/supabase/client";

describe("a dashboard that can't reach the server", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("tries again soon, and never less than twice a minute", () => {
    expect([0, 1, 2, 3, 4, 20].map(retryDelay)).toEqual([3_000, 6_000, 12_000, 24_000, 30_000, 30_000]);
  });

  it("never takes a stranger's empty answer for the owner's", () => {
    const url = "https://x.supabase.co/rest/v1/restaurants?select=*";
    const owner = new Headers({ Authorization: "Bearer the-owner" });
    expect(asksAsStranger(url, new Headers(), true, "/dashboard")).toBe(true);
    expect(asksAsStranger(url, owner, true, "/dashboard")).toBe(false);
    // Guests, guest menus and signing in itself are fine without a login.
    expect(asksAsStranger(url, new Headers(), false, "/")).toBe(false);
    expect(asksAsStranger(url, new Headers(), true, "/m/spice")).toBe(false);
    expect(asksAsStranger("https://x.supabase.co/auth/v1/token", new Headers(), true, "/dashboard")).toBe(false);
  });

  it("isn't held up by device storage that never answers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("indexedDB", { open: () => ({}) });
    const shown: string[] = [];
    const done = loadWithCopy("k", () => new Promise<string>((resolve) => setTimeout(() => resolve("fresh"), 2_500)), (value) => shown.push(value));
    await vi.advanceTimersByTimeAsync(6_000);
    await done;
    expect(shown).toEqual(["fresh"]);
  });

  it("loads a new release once, and doesn't go round and round", () => {
    const store = new Map<string, string>();
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    const gone = Object.assign(new Error("Failed to load chunk /_next/static/a.js"), { name: "ChunkLoadError" });
    expect(isStaleFiles(new Error("x is undefined"))).toBe(false);
    expect([reloadForNewFiles(gone), reloadForNewFiles(gone)]).toEqual([true, false]);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
