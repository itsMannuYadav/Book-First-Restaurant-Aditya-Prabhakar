import type { ReactNode } from "react";
import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { ParentCredit } from "@/features/legal/parent-credit";
import { longDate } from "@/lib/seo/dates";
import { seoPage } from "@/lib/seo/pages";
import { VisitCounter } from "@/lib/seo/visit-counter";

export const LEGAL_LINKS = [
  { href: ROUTES.about, label: "About us" },
  { href: ROUTES.contact, label: "Contact us" },
  { href: ROUTES.pricing, label: "Pricing" },
  { href: ROUTES.guides, label: "Tools and guides" },
  { href: ROUTES.terms, label: "Terms and conditions" },
  { href: ROUTES.privacy, label: "Privacy policy" },
  { href: ROUTES.refunds, label: "Refunds and cancellation" },
  { href: ROUTES.shipping, label: "Shipping and delivery" },
];

export function LegalPage({ path, title, intro, children }: { path: string; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12">
      <VisitCounter />
      <Link href={ROUTES.home} className="text-sm font-semibold text-brand-ink hover:underline">
        {BRAND.name}
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated {longDate(seoPage(path).updated)}</p>
      <div className="mt-6 space-y-4 leading-relaxed [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:font-heading [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:font-semibold [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">
        <p>{intro}</p>
        {children}
      </div>
      <nav aria-label="Policies" className="mt-12 border-t border-border pt-6">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {LEGAL_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="hover:underline">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <ParentCredit className="mt-6 text-sm text-muted-foreground" />
    </main>
  );
}
