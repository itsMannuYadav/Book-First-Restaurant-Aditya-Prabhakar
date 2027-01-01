import { BUSINESS } from "@/constants/business";
import { ADD_ONS, ADD_ON_KEYS, TRIAL_DAYS, formatRupees } from "@/constants/plan";
import { SITE_URL } from "@/constants/site";
import { SEO_PAGES, type SeoPage } from "@/lib/seo/pages";

export const dynamic = "force-static";

/** A short summary for AI tools that read it. Google says it does not. */
export function GET() {
  const pages = (SEO_PAGES as SeoPage[]).filter((page) => page.summary);
  const text = `# My Menu

> A QR code menu for restaurants, cafés and dhabas in India. The menu is free, with no dish limit. Made by ${BUSINESS.legalName}, Lucknow.

- Free: the menu, themes, 10 Indian languages, veg and non-veg filters, dish videos and the QR code.
- Paid add-ons: ${ADD_ON_KEYS.map((key) => `${ADD_ONS[key].name} ${formatRupees(ADD_ONS[key].monthly)} a month`).join(", ")}. Each has a ${TRIAL_DAYS}-day free trial.
- Guests need no app and no account. Owners use it in a web browser.
- New restaurants are checked by a person before their menu goes live.
- Not a fit for restaurants that get many Zomato or Swiggy orders a day: those are keyed in by hand.

## Pages

${pages.map((page) => `- [${page.title}](${SITE_URL}${page.path}): ${page.summary}`).join("\n")}

## Contact

${BUSINESS.email}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
