import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import credits from "@/data/dish-photo-credits.json";
import { ParentCredit } from "@/features/legal/parent-credit";
import { CATALOG_DISHES } from "@/data/dish-catalog";

export const metadata: Metadata = {
  title: "Photo credits",
  description: `Who took the dish photos in the ${BRAND.name} library, and their licences.`,
  robots: { index: false },
};

const dishName = new Map(CATALOG_DISHES.map((dish) => [dish.id, dish.name]));

export default function PhotoCreditsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <Link href={ROUTES.home} className="text-sm font-semibold text-brand-ink hover:underline">
        {BRAND.name}
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-semibold">Photo credits</h1>
      <p className="mt-3 text-muted-foreground">
        The dish photos in our library come from Wikimedia Commons. Thank you to everyone who shared
        them. We cropped and resized each one. Photos under a CC BY-SA licence stay under that
        licence, including our cropped versions.
      </p>
      <ul className="mt-8 divide-y divide-border">
        {credits.map((credit) => (
          <li key={credit.page} className="py-3 text-sm">
            <span className="font-semibold">
              {credit.dishes.map((id) => dishName.get(id) ?? id).join(", ")}
            </span>
            <span className="block break-words text-muted-foreground">
              <a href={credit.page} rel="noreferrer" target="_blank" className="underline underline-offset-2">
                {credit.title}
              </a>{" "}
              by {credit.author},{" "}
              {credit.licenceUrl ? (
                <a href={credit.licenceUrl} rel="noreferrer license" target="_blank" className="underline underline-offset-2">
                  {credit.licence}
                </a>
              ) : (
                credit.licence
              )}
            </span>
          </li>
        ))}
      </ul>
      <ParentCredit className="mt-8 text-sm text-muted-foreground" />
    </main>
  );
}
