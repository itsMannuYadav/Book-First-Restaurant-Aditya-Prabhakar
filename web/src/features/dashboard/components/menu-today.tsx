"use client";

import Link from "next/link";
import { Images, PartyPopper } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { matchDishPhoto, shownPhoto } from "@/lib/menu/dish-photos";
import { OCCASIONS, istDate, upcomingOccasions } from "@/lib/menu/occasions";
import { usePlatform } from "@/lib/platform/use-platform";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";
import type { MenuItemRecord, Restaurant } from "@/types";

const dayText = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });

/** What the menu is doing by itself today: a festival look, photos we can add. */
export function MenuToday({ restaurant, items }: { restaurant: Restaurant; items: MenuItemRecord[] }) {
  const platform = usePlatform();
  const today = istDate();
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const look =
    restaurant.status === "published" && restaurant.autoThemes !== "off"
      ? upcomingOccasions(today, restaurant.address ?? "", 6, platform).find(
          (w) => w.from <= soon && !restaurant.mutedOccasions.includes(w.id),
        )
      : undefined;
  const photos = items.filter(
    (item) => !shownPhoto(item.imageUrl, platform) && matchDishPhoto(item.name, item.tags, platform),
  ).length;
  if (!look && !photos) return null;

  const festival = look ? t(OCCASIONS[look.id].name) : "";
  const on = Boolean(look && look.from <= today);

  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
      {look ? (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
          <PartyPopper className="size-5 shrink-0 text-primary" aria-hidden />
          <p className="min-w-0 flex-1 basis-52 text-sm">
            <span className="block font-semibold text-foreground">
              {on
                ? t("Your menu is dressed up for {festival}", { festival })
                : t("Your {festival} look starts on {from}", { festival, from: dayText(look.from) })}
            </span>
            <span className="text-muted-foreground">
              {on
                ? t("Until {to}. Then your own theme comes back by itself.", { to: dayText(look.to) })
                : t("It comes on by itself. You don’t have to do anything.")}
            </span>
          </p>
          <div className="flex gap-2">
            <a
              href={`${ROUTES.publicMenu(restaurant.slug)}?occasion=${look.id}`}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              {t("Preview")}
            </a>
            <Link href={ROUTES.themes} className={cn(buttonVariants({ variant: "ghost" }))}>
              {t("Festival settings")}
            </Link>
          </div>
        </li>
      ) : null}
      {photos ? (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
          <Images className="size-5 shrink-0 text-primary" aria-hidden />
          <p className="min-w-0 flex-1 basis-52 text-sm">
            <span className="block font-semibold text-foreground">
              {photos === 1
                ? t("We have a photo for 1 of your dishes.")
                : t("We have photos for {n} of your dishes.", { n: photos })}
            </span>
            <span className="text-muted-foreground">{t("Add them now, swap in your own any time.")}</span>
          </p>
          <Link href={ROUTES.menuItems} className={cn(buttonVariants({ variant: "outline" }))}>
            {t("Add photos")}
          </Link>
        </li>
      ) : null}
    </ul>
  );
}
