import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { BUSINESS } from "@/constants/business";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { LEGAL_LINKS } from "@/features/legal/legal-page";
import { GUIDE_CARDS } from "@/features/guides/cards";
import { longDate } from "@/lib/seo/dates";
import { seoPage } from "@/lib/seo/pages";
import { StructuredData, breadcrumbs } from "@/lib/seo/structured-data";
import { VisitCounter } from "@/lib/seo/visit-counter";

const WORDS = {
  en: {
    home: "Home",
    guides: "Tools and guides",
    by: "By the My Menu team",
    updated: "Updated",
    start: "Start free",
    ctaTitle: "Put your menu on every table",
    ctaBody: "My Menu is free, with no dish limit. Add your dishes, print the QR code, and change prices whenever you like.",
    create: "Create your menu free",
    sample: "See a sample menu",
    more: "More for restaurant owners",
  },
  hi: {
    home: "होम",
    guides: "टूल और गाइड",
    by: "My Menu टीम",
    updated: "अपडेट",
    start: "फ्री शुरू करें",
    ctaTitle: "हर टेबल पर अपना मेन्यू रखें",
    ctaBody: "My Menu का मेन्यू फ्री है और डिश की कोई सीमा नहीं। डिश जोड़ें, QR कोड छापें और दाम जब चाहें बदलें।",
    create: "फ्री मेन्यू बनाएं",
    sample: "सैंपल मेन्यू देखें",
    more: "रेस्टोरेंट मालिकों के लिए और",
  },
};

/** The frame around every guide and free tool. */
export function GuidePage({
  path,
  crumb,
  title,
  intro,
  lang = "en",
  graph = [],
  children,
}: {
  path: string;
  crumb: string;
  title: string;
  /** The answer, in the first lines. */
  intro: ReactNode;
  lang?: "en" | "hi";
  graph?: object[];
  children: ReactNode;
}) {
  const words = WORDS[lang];
  const isIndex = path === ROUTES.guides;
  const crumbs = [
    { name: words.home, path: ROUTES.home },
    { name: words.guides, path: ROUTES.guides },
    ...(isIndex ? [] : [{ name: crumb, path }]),
  ];
  const others = GUIDE_CARDS.filter((card) => card.path !== path);
  return (
    <div lang={lang} className="flex min-h-screen flex-col bg-background text-foreground print:block print:min-h-0 print:bg-white">
      <VisitCounter />
      <StructuredData graph={[breadcrumbs(crumbs), ...graph]} />
      <header className="border-b border-border bg-card print:hidden">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-5 py-3">
          <Link href={ROUTES.home}>
            <BrandLogo className="h-9" />
          </Link>
          <Link href={ROUTES.signup} className={buttonVariants()}>
            {words.start}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:py-10 print:max-w-none print:p-0">
        <nav aria-label="Breadcrumb" className="print:hidden">
          <ol className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
            {crumbs.map((item, i) => (
              <li key={item.path} className="flex gap-x-2">
                {i ? <span aria-hidden>/</span> : null}
                {i === crumbs.length - 1 ? (
                  <span aria-current="page">{item.name}</span>
                ) : (
                  <Link href={item.path} className="underline underline-offset-2">
                    {item.name}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <div className="print:hidden">
          <h1 className="mt-4 font-heading text-3xl leading-tight font-semibold text-balance sm:text-4xl">{title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            <Link href={ROUTES.about} className="underline underline-offset-2">
              {words.by}
            </Link>
            {" · "}
            {words.updated} {longDate(seoPage(path).updated, lang === "hi" ? "hi-IN" : "en-IN")}
          </p>
        </div>
        <div className="guide-body mt-6 space-y-4 leading-relaxed [&_h2]:mt-10 [&_h2]:scroll-mt-6 [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:leading-snug [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:font-heading [&_h3]:text-lg [&_h3]:font-semibold [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p_a]:underline [&_p_a]:underline-offset-2 [&_ul]:list-disc [&_ul]:pl-5 [&_li_a]:underline [&_li_a]:underline-offset-2">
          <div className="text-lg print:hidden">{intro}</div>
          {children}
        </div>
        <aside className="mt-12 rounded-2xl border border-border bg-brand-tint p-6 print:hidden">
          <p className="font-heading text-xl font-semibold">{words.ctaTitle}</p>
          <p className="mt-2">{words.ctaBody}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={ROUTES.signup} className={buttonVariants({ size: "lg" })}>
              {words.create}
            </Link>
            <Link href={ROUTES.publicMenu(DEMO_MENU_SLUG)} className={buttonVariants({ size: "lg", variant: "outline" })}>
              {words.sample}
            </Link>
          </div>
        </aside>
        {isIndex ? null : (
          <nav aria-label={words.more} className="mt-10 print:hidden">
            <p className="font-heading text-xl font-semibold">{words.more}</p>
            <ul className="mt-3 space-y-2">
              {others.map((card) => (
                <li key={card.path}>
                  <Link href={card.path} lang={card.lang} className="inline-block py-1 underline underline-offset-2">
                    {card.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </main>
      <footer className="border-t border-border print:hidden">
        <div className="mx-auto w-full max-w-3xl px-5 py-8 text-sm text-muted-foreground">
          <ul className="flex flex-wrap gap-x-5 gap-y-3">
            {LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="hover:underline">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4">
            My Menu is made by{" "}
            <a href={BUSINESS.website} className="underline underline-offset-2">
              {BUSINESS.legalName}
            </a>
            , Lucknow.
          </p>
        </div>
      </footer>
    </div>
  );
}

/** Lets a wide table scroll sideways on a phone instead of stretching the page. */
export function GuideTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-xl border border-border bg-card print:hidden">
      <table className="w-full min-w-[34rem] text-left text-[15px] [&_td]:border-t [&_td]:border-border [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_tbody_th]:border-t [&_tbody_th]:border-border [&_th]:px-4 [&_th]:py-3 [&_th]:align-top [&_thead]:bg-muted">
        {children}
      </table>
    </div>
  );
}
