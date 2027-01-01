import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { ADD_ONS, ADD_ON_KEYS } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { SITE_URL } from "@/constants/site";
import { seoPage } from "@/lib/seo/pages";

/** Facts for search engines. Everything here must also be visible on the page. */

const ORGANIZATION = `${SITE_URL}/#organization`;
const PARENT = {
  "@type": "Organization",
  "@id": "https://www.myparaverse.company/#organization",
  name: BUSINESS.legalName,
  url: BUSINESS.website,
};

const organization = {
  "@type": "Organization",
  "@id": ORGANIZATION,
  name: BRAND.name,
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/icon.svg`,
  email: BUSINESS.email,
  address: { "@type": "PostalAddress", addressLocality: "Lucknow", addressRegion: "Uttar Pradesh", addressCountry: "IN" },
  parentOrganization: PARENT,
};

const url = (path: string) => `${SITE_URL}${path}`;

export function homeGraph() {
  return [
    organization,
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: BRAND.name, url: `${SITE_URL}/`, inLanguage: "en-IN", publisher: { "@id": ORGANIZATION } },
    {
      "@type": "WebApplication",
      name: BRAND.name,
      url: `${SITE_URL}/`,
      description: seoPage(ROUTES.home).description,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any, in a web browser",
      publisher: { "@id": ORGANIZATION },
      offers: [
        { "@type": "Offer", name: "QR menu", price: 0, priceCurrency: "INR" },
        ...ADD_ON_KEYS.map((key) => ({
          "@type": "Offer",
          name: `${ADD_ONS[key].name}, per month`,
          price: ADD_ONS[key].monthly,
          priceCurrency: "INR",
        })),
      ],
    },
  ];
}

export function aboutGraph() {
  return [organization, { "@type": "AboutPage", url: url(ROUTES.about), name: seoPage(ROUTES.about).title, about: { "@id": ORGANIZATION } }];
}

export type Crumb = { name: string; path: string };

export function breadcrumbs(crumbs: Crumb[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, item: url(crumb.path) })),
  };
}

export function articleGraph({ path, headline, published, language = "en-IN" }: { path: string; headline: string; published: string; language?: string }) {
  const page = seoPage(path);
  return {
    "@type": "Article",
    headline,
    description: page.description,
    url: url(path),
    mainEntityOfPage: url(path),
    image: `${SITE_URL}/opengraph-image`,
    inLanguage: language,
    datePublished: published,
    dateModified: page.updated,
    author: { "@type": "Organization", name: `The ${BRAND.name} team`, url: url(ROUTES.about) },
    publisher: organization,
  };
}

export function toolGraph(path: string, name: string) {
  return {
    "@type": "WebApplication",
    name,
    url: url(path),
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any, in a web browser",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
    publisher: organization,
  };
}

export function StructuredData({ graph }: { graph: object[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }}
    />
  );
}
