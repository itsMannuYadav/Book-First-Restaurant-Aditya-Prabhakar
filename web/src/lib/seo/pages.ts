import { ROUTES } from "@/constants/routes";

/**
 * Every public page search engines should list, in one place. Page titles,
 * descriptions, canonical links, the sitemap, llms.txt and IndexNow all read
 * this list, and tests/seo.test.ts fails when a public page is missing from it.
 *
 * `updated` is the day the page's content last really changed. Google ignores
 * sitemap dates it catches being wrong, so never bump it for a small style fix.
 */
export interface SeoPage {
  path: string;
  /** The whole <title>, 60 characters or less. */
  title: string;
  /** 70 to 160 characters. */
  description: string;
  /** YYYY-MM-DD */
  updated: string;
  /** Short line for llms.txt; leave out for pages not worth listing there. */
  summary?: string;
}

export const SEO_PAGES = [
  {
    path: ROUTES.home,
    title: "Free QR Code Menu for Restaurants in India | My Menu",
    description:
      "Make a QR code menu for your restaurant or café, free, with no dish limit. 10 Indian languages, veg filters and instant price changes. Guests need no app.",
    updated: "2027-01-01",
    summary: "What My Menu does, with a menu you can try.",
  },
  {
    path: ROUTES.pricing,
    title: "My Menu Pricing: Free QR Menu, Add-ons from ₹99",
    description:
      "The QR menu is free with no dish limit. Table ordering is ₹299, GST billing ₹199 and staff logins ₹99 a month. Each has a 14-day free trial, no card needed.",
    updated: "2027-01-01",
    summary: "Every price in rupees, and what is free.",
  },
  {
    path: ROUTES.ownerDemo,
    title: "Try the Restaurant Dashboard, No Sign-up | My Menu",
    description:
      "Open a working sample of the owner's side: take a table order, make a GST bill, change a price and read the day's sales report. No account needed.",
    updated: "2027-01-01",
    summary: "A working sample of the owner's side, without an account.",
  },
  {
    path: ROUTES.publicMenu("cafe-aroma"),
    title: "Sample QR Menu: See What Your Guests See | My Menu",
    description:
      "A sample café menu, just as it opens when a guest scans the QR code. Try the veg filter, change the language and look through the dishes.",
    updated: "2026-12-31",
    summary: "A sample menu for a made-up café.",
  },
  {
    path: ROUTES.guides,
    title: "Free Tools and Guides for Restaurant Owners | My Menu",
    description:
      "A restaurant GST calculator, a KOT maker, a menu QR code maker and plain guides for restaurants, cafés and dhabas in India. Free, with no sign-up.",
    updated: "2027-01-01",
  },
  {
    path: ROUTES.guideQrMenu,
    title: "How to Make a QR Code Menu for a Restaurant, Free",
    description:
      "Three ways to put your menu behind a QR code, what each one costs, how big to print the code, and a free QR code maker for a menu link you already have.",
    updated: "2027-01-01",
    summary: "Three ways to do it, print sizes, and a free QR code maker.",
  },
  {
    path: ROUTES.guideQrMenuHindi,
    title: "मेन्यू कार्ड का QR कोड कैसे बनाएं (फ्री) | My Menu",
    description:
      "रेस्टोरेंट, कैफ़े या ढाबे के मेन्यू का QR कोड बनाने के तीन तरीके, खर्च, छापने का सही साइज़ और एक फ्री QR कोड मेकर।",
    updated: "2027-01-01",
    summary: "The QR code menu guide in Hindi.",
  },
  {
    path: ROUTES.toolGst,
    title: "Restaurant GST Calculator and Bill Format | My Menu",
    description:
      "Add your dishes to get CGST, SGST, round-off and the total, then print a sample restaurant bill. Covers 5%, 18% and composition, free and without sign-up.",
    updated: "2027-01-01",
    summary: "Works out CGST, SGST and round-off, and prints a sample bill.",
  },
  {
    path: ROUTES.guideKot,
    title: "KOT in a Restaurant: Full Form, Format, Free KOT Maker",
    description:
      "KOT means kitchen order ticket. See what goes on one, how it differs from a bill, a sample format, and a free maker that prints on thermal or plain paper.",
    updated: "2027-01-01",
    summary: "What a kitchen order ticket is, its format, and a free maker.",
  },
  {
    path: ROUTES.about,
    title: "About My Menu: Who Makes It and Who It Is For",
    description:
      "My Menu is a QR menu and billing app for small restaurants, cafés and dhabas in India, made by My ParaVerse in Lucknow. What it does, and what it doesn't.",
    updated: "2027-01-01",
    summary: "Who makes it, who it suits, and what it does not do.",
  },
  {
    path: ROUTES.contact,
    title: "Contact My Menu",
    description:
      "Email the My Menu team about your restaurant's menu, an add-on payment, a complaint or your data. We aim to reply within two working days.",
    updated: "2026-12-31",
    summary: "Email address and location.",
  },
  {
    path: ROUTES.signup,
    title: "Create Your Free QR Menu | My Menu",
    description:
      "Sign up with Google or email, add your dishes and prices, and print the QR code for your tables. The menu is free, and no card is needed.",
    updated: "2027-01-01",
  },
  {
    path: ROUTES.login,
    title: "Owner Sign In | My Menu",
    description:
      "Sign in to My Menu to change prices, mark dishes sold out, take table orders and make bills for your restaurant or café.",
    updated: "2027-01-01",
  },
  {
    path: ROUTES.terms,
    title: "Terms and Conditions | My Menu",
    description:
      "The terms for restaurants and cafés using My Menu: accounts, what you may publish, add-on payments and what happens when things go wrong.",
    updated: "2026-12-31",
  },
  {
    path: ROUTES.privacy,
    title: "Privacy Policy | My Menu",
    description:
      "What My Menu collects from restaurant owners, staff and guests, why, which companies handle it, and how to see, correct or delete your data.",
    updated: "2027-01-01",
  },
  {
    path: ROUTES.refunds,
    title: "Refunds and Cancellation | My Menu",
    description:
      "How to stop a My Menu add-on and when you get money back. Nothing renews on its own, and the QR menu stays free after an add-on ends.",
    updated: "2026-12-31",
  },
  {
    path: ROUTES.shipping,
    title: "Shipping and Delivery | My Menu",
    description:
      "My Menu is an online service, so nothing is shipped. When your free menu and paid add-ons start working after you sign up or pay.",
    updated: "2026-12-31",
  },
] satisfies SeoPage[];

export function seoPage(path: string): SeoPage {
  const page = SEO_PAGES.find((entry) => entry.path === path);
  if (!page) throw new Error(`Add ${path} to SEO_PAGES in src/lib/seo/pages.ts`);
  return page;
}
