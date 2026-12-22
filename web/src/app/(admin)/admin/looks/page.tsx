"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { PlatformGate } from "@/features/admin/components/platform-gate";
import { useAdminPlatform } from "@/features/admin/hooks/use-admin-platform";
import type { AdminPlatform } from "@/lib/admin/platform-server";
import {
  OCCASIONS,
  isMovingOccasion,
  istDate,
  occasionDay,
  upcomingOccasions,
  type OccasionWindow,
} from "@/lib/menu/occasions";
import { cn } from "@/lib/utils";

/** An address in Kerala, so Onam is listed too. */
const EVERYWHERE = "Kerala";

const dayText = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Tools = Pick<ReturnType<typeof useAdminPlatform>, "saving" | "patch">;

export default function AdminLooksPage() {
  const { data, error, saving, patch } = useAdminPlatform();
  return (
    <div>
      <PageHeader
        title="Festival looks"
        description="Menus dress up for these by themselves. What you set here applies to every restaurant. Owners can still turn looks off for their own menu."
      />
      <PlatformGate data={data} error={error}>
        {(ready) => <Looks data={ready} saving={saving} patch={patch} />}
      </PlatformGate>
    </div>
  );
}

function Looks({ data, saving, patch }: { data: AdminPlatform } & Tools) {
  const { settings } = data;
  const today = istDate();
  const seen = new Set<string>();
  // Muted ones stay in the list: this is where they are turned back on.
  const next = upcomingOccasions(today, EVERYWHERE, 100, { ...settings, looksOn: true, mutedOccasions: [] }).filter(
    (w) => !seen.has(w.id) && seen.add(w.id),
  );

  return (
    <>
      <div className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-card p-4">
        <p className="min-w-0 flex-1">
          <span id="looks-on" className="block font-semibold text-foreground">
            Festival and season looks
          </span>
          <span className="text-sm text-muted-foreground">
            {settings.looksOn ? "On for every restaurant that hasn’t turned them off." : "Off. Every menu shows its own theme."}
          </span>
        </p>
        <Switch
          checked={settings.looksOn}
          disabled={saving !== null}
          aria-labelledby="looks-on"
          onCheckedChange={(on) => void patch("looks", { looksOn: on }, on ? "Looks are on" : "Looks are off everywhere")}
        />
      </div>
      <ul className={cn("mt-4 divide-y divide-border rounded-2xl border border-border bg-card", !settings.looksOn && "opacity-60")}>
        {next.map((w) => (
          <Festival key={`${w.id}-${w.day}`} window={w} today={today} settings={settings} saving={saving} patch={patch} />
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        Eid depends on the moon and can move by a day. If it does, choose the right date here. Dates are filled in up to 2030.
      </p>
    </>
  );
}

function Festival({
  window: w,
  today,
  settings,
  saving,
  patch,
}: { window: OccasionWindow; today: string; settings: AdminPlatform["settings"] } & Tools) {
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(w.day);
  const { name } = OCCASIONS[w.id];
  const year = w.day.slice(0, 4);
  const key = `${w.id}-${year}`;
  const muted = settings.mutedOccasions.includes(w.id);
  const listed = occasionDay(w.id, Number(year));
  const corrected = Object.hasOwn(settings.occasionDays, key);

  async function saveDay(next: string | null) {
    if (await patch(w.id, { occasionKey: key, day: next }, `${name} date saved`)) setEditing(false);
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5">
      <p className="min-w-0 flex-1 basis-56">
        <span className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
          {name}
          {w.from <= today && !muted && settings.looksOn ? (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">On now</span>
          ) : null}
        </span>
        <span className="block text-sm text-muted-foreground">
          {dayText(w.day)}
          {corrected ? " (corrected)" : ""}. Look runs {dayText(w.from)} to {dayText(w.to)}.
        </span>
      </p>
      <div className="flex items-center gap-1.5">
        {isMovingOccasion(w.id) ? (
          <Button type="button" size="sm" variant="ghost" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            Change date
          </Button>
        ) : null}
        <a
          href={`${ROUTES.publicMenu(DEMO_MENU_SLUG)}?occasion=${w.id}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-brand-ink hover:underline"
        >
          Preview
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
        <Switch
          checked={!muted}
          disabled={saving !== null || !settings.looksOn}
          aria-label={`${name} look for every restaurant`}
          onCheckedChange={(on) =>
            void patch(w.id, { muteOccasion: w.id, muted: !on }, on ? `${name} look is on` : `${name} look is off everywhere`)
          }
        />
      </div>
      {editing ? (
        <form
          className="flex w-full flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void saveDay(day);
          }}
        >
          <Input
            type="date"
            required
            className="w-44"
            aria-label={`${name} date`}
            min={`${year}-01-01`}
            max={`${year}-12-31`}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={saving !== null || day === w.day}>
            Save date
          </Button>
          {corrected && listed ? (
            <Button type="button" size="sm" variant="outline" disabled={saving !== null} onClick={() => void saveDay(null)}>
              Back to {dayText(listed)}
            </Button>
          ) : null}
        </form>
      ) : null}
    </li>
  );
}
