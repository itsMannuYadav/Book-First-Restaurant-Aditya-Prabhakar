import Link from "next/link";
import { ROUTES } from "@/constants/routes";
import { GUIDE_CARDS } from "@/features/guides/cards";
import { GuidePage } from "@/features/guides/guide-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata(ROUTES.guides);

export default function GuidesPage() {
  return (
    <GuidePage
      path={ROUTES.guides}
      crumb="Tools and guides"
      title="Free tools and guides for restaurant owners"
      intro={<p>Small tools for the counter and the kitchen. They work on a phone, cost nothing, and need no account.</p>}
    >
      <ul className="!list-none space-y-3 !pl-0">
        {GUIDE_CARDS.map((card) => (
          <li key={card.path} lang={card.lang}>
            <Link href={card.path} className="block rounded-2xl border border-border bg-card p-5 !no-underline transition-colors hover:border-brand/60">
              <h2 className="!mt-0 !text-xl">{card.title}</h2>
              <p className="mt-1 text-muted-foreground">{card.body}</p>
            </Link>
          </li>
        ))}
      </ul>
    </GuidePage>
  );
}
