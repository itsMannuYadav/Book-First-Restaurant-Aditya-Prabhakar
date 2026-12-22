"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { PlatformPatch } from "@/app/api/admin/platform/route";
import { AdminApiError, adminFetch } from "@/lib/admin/api-client";
import type { AdminPlatform } from "@/lib/admin/platform-server";
import { setPlatform } from "@/lib/platform/use-platform";

const messageOf = (err: unknown) =>
  err instanceof AdminApiError ? err.message : "Something went wrong. Please try again.";

/** The team's platform settings, with one way to change them. */
export function useAdminPlatform() {
  const [data, setData] = useState<AdminPlatform | null>(null);
  const [error, setError] = useState("");
  /** Which control is saving, so only that one waits. */
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    adminFetch<AdminPlatform>("/api/admin/platform")
      .then((next) => !cancelled && setData(next))
      .catch((err) => !cancelled && setError(messageOf(err)));
    return () => {
      cancelled = true;
    };
  }, []);

  const send = useCallback(async (key: string, path: string, init: RequestInit, done: string) => {
    setSaving(key);
    try {
      const next = await adminFetch<AdminPlatform>(path, init);
      setData(next);
      setPlatform(next.settings);
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(messageOf(err));
      return false;
    } finally {
      setSaving(null);
    }
  }, []);

  const patch = (key: string, change: PlatformPatch, done = "Saved") =>
    send(key, "/api/admin/platform", { method: "PATCH", body: JSON.stringify(change) }, done);

  return { data, error, saving, send, patch };
}
