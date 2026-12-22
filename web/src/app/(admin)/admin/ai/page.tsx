"use client";

import { useState } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PlatformGate } from "@/features/admin/components/platform-gate";
import { useAdminPlatform } from "@/features/admin/hooks/use-admin-platform";
import type { AdminPlatform } from "@/lib/admin/platform-server";
import { cn } from "@/lib/utils";

type Tools = Pick<ReturnType<typeof useAdminPlatform>, "saving" | "patch">;

export default function AdminAiPage() {
  const { data, error, saving, patch } = useAdminPlatform();
  return (
    <div>
      <PageHeader title="AI usage" description="Menu scan and auto-translate cost money each time an owner uses them." />
      <PlatformGate data={data} error={error}>
        {(ready) => <Usage key={ready.ai.limit} data={ready} saving={saving} patch={patch} />}
      </PlatformGate>
    </div>
  );
}

function Usage({ data, saving, patch }: { data: AdminPlatform } & Tools) {
  const { ai, settings } = data;
  const [limit, setLimit] = useState(String(ai.limit));
  const share = Math.min(1, ai.used / ai.limit);
  const value = Number(limit);
  const valid = Number.isInteger(value) && value >= 1 && value <= 100_000;

  return (
    <div className="mt-6 space-y-4">
      {!ai.keySet ? (
        <p role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          AI isn’t set up. Add <code>ANTHROPIC_API_KEY</code> to the hosting settings and redeploy. Until then owners see a message
          that it isn’t available.
        </p>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-5" aria-labelledby="ai-count">
        <h2 id="ai-count" className="text-sm text-muted-foreground">
          Requests in this 24-hour window
        </h2>
        <p className="mt-1 font-heading text-3xl font-bold text-foreground tabular-nums">
          {ai.used.toLocaleString("en-IN")}
          <span className="text-lg font-medium text-muted-foreground"> of {ai.limit.toLocaleString("en-IN")}</span>
        </p>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/10"
          role="progressbar"
          aria-labelledby="ai-count"
          aria-valuenow={ai.used}
          aria-valuemin={0}
          aria-valuemax={ai.limit}
        >
          <div className={cn("h-full rounded-full", share >= 0.9 ? "bg-red-600" : "bg-primary")} style={{ width: `${share * 100}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {ai.resetsAt
            ? `Starts again ${new Date(ai.resetsAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.`
            : "Nobody has used it since the last window ended."}{" "}
          One scanned page or one translate request counts as one.
        </p>
      </section>

      <form
        className="rounded-2xl border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void patch("limit", { aiDailyLimit: value }, "Daily limit saved");
        }}
      >
        <Label htmlFor="ai-limit">Daily limit for the whole platform</Label>
        <p id="ai-limit-help" className="mt-1 text-sm text-muted-foreground">
          When it’s reached, AI stops for everyone until the window ends. Each restaurant also has its own smaller limit.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            id="ai-limit"
            type="number"
            inputMode="numeric"
            min={1}
            max={100000}
            className="w-36"
            aria-describedby="ai-limit-help"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
          <Button type="submit" disabled={!valid || value === ai.limit || saving !== null}>
            Save limit
          </Button>
          {ai.ownLimit ? (
            <Button
              type="button"
              variant="outline"
              disabled={saving !== null}
              onClick={() => void patch("limit", { aiDailyLimit: null }, "Back to the server’s limit")}
            >
              Use the server’s default
            </Button>
          ) : null}
        </div>
      </form>

      <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5">
        <p className="min-w-0 flex-1">
          <span id="scan-on" className="block font-semibold text-foreground">
            Menu scan
          </span>
          <span className="text-sm text-muted-foreground">
            {settings.scanOn ? "Owners can scan their printed menu." : "Paused. The scan buttons are hidden from owners."}
          </span>
        </p>
        <Switch
          checked={settings.scanOn}
          disabled={saving !== null}
          aria-labelledby="scan-on"
          onCheckedChange={(on) => void patch("scan", { scanOn: on }, on ? "Menu scan is on" : "Menu scan is paused")}
        />
      </div>
    </div>
  );
}
