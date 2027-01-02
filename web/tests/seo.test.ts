import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { gstBill } from "@/features/guides/gst-bill";
import { menuLink } from "@/features/guides/menu-link";
import { QR_GUIDE_LANGUAGES } from "@/lib/seo/languages";
import { SEO_PAGES } from "@/lib/seo/pages";
import { countedVisit } from "@/lib/seo/visit-counter";

const ROOT = join(__dirname, "..");
const APP = join(ROOT, "src/app");
/** Signed-in areas, which their layouts mark noindex. */
const PRIVATE = ["(admin)", "(dashboard)"];
/** Public on purpose, but not for search results. Add a page here only with a reason. */
const UNLISTED = new Set([
  "/staff-login", // staff reach it from their restaurant's link
  "/photo-credits", // licences
  "/m/[slug]", // each restaurant's own menu
  "/b/[link]", // a guest's own bill
  ...["tables", "reports", "orders", "billing", "menu"].map((screen) => `/owner-demo/${screen}`), // listed once, as /owner-demo
]);

function pagesIn(dir: string, route = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isFile()) return entry.name === "page.tsx" ? [route || "/"] : [];
    if (!entry.isDirectory() || PRIVATE.includes(entry.name) || entry.name === "api") return [];
    return pagesIn(join(dir, entry.name), entry.name.startsWith("(") ? route : `${route}/${entry.name}`);
  });
}

describe("search engine details", () => {
  const listed = SEO_PAGES.map((page) => page.path);
  const pages = pagesIn(APP);

  it("lists every public page", () => {
    const missing = pages.filter((path) => !listed.includes(path) && !UNLISTED.has(path));
    expect(missing, "Add these to SEO_PAGES in src/lib/seo/pages.ts").toEqual([]);
  });

  it("lists only pages that exist, once each", () => {
    expect(listed.filter((path) => !pages.includes(path) && path !== ROUTES.publicMenu(DEMO_MENU_SLUG))).toEqual([]);
    expect(new Set(listed).size).toBe(listed.length);
  });

  it.each(SEO_PAGES)("$path has a fitting title, description and date", ({ title, description, updated }) => {
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // A day's grace, as India is ahead of the build server.
    expect(Date.parse(updated)).toBeLessThan(Date.now() + 86_400_000);
  });

  it("never repeats a title or description", () => {
    expect(new Set(SEO_PAGES.map((p) => p.title)).size).toBe(SEO_PAGES.length);
    expect(new Set(SEO_PAGES.map((p) => p.description)).size).toBe(SEO_PAGES.length);
  });

  it("keeps signed-in screens out of search", () => {
    for (const area of PRIVATE) expect(readFileSync(join(APP, area, "layout.tsx"), "utf8")).toContain("metadata = PRIVATE_PAGE");
  });

  it("points each language at a listed page", () => {
    for (const path of Object.values(QR_GUIDE_LANGUAGES)) expect(listed).toContain(path);
  });

  it("serves the IndexNow key the script sends", () => {
    const key = readFileSync(join(ROOT, "scripts/indexnow.mjs"), "utf8").match(/KEY = "([\da-f]+)"/)![1];
    expect(existsSync(join(ROOT, `public/${key}.txt`))).toBe(true);
    expect(readFileSync(join(ROOT, `public/${key}.txt`), "utf8")).toBe(key);
  });
});

describe("visit counter", () => {
  const count = (path: string) => countedVisit({ type: "pageview", url: `https://a.test${path}` })?.url ?? null;

  it("counts our own pages without what follows the ?", () => {
    for (const { path } of SEO_PAGES) if (!path.startsWith("/m/")) expect(count(`${path}?x=1`)).toBe(`https://a.test${path}`);
  });

  it("drops restaurants' menus and signed-in screens", () => {
    for (const path of ["/m/some-cafe?table=4", "/dashboard", "/billing/123", "/admin", "/staff-login"]) expect(count(path)).toBeNull();
  });
});

describe("free tools", () => {
  const rows = [{ name: "Thali", quantity: "1", price: "840" }];

  it("adds GST, or takes it out of prices that include it", () => {
    expect(gstBill({ rows, choice: "5", included: false, discountPercent: "" }).totals).toMatchObject({ subtotal: 840, total: 882, tax: { cgstAmount: 21, sgstAmount: 21 } });
    expect(gstBill({ rows, choice: "5", included: true, discountPercent: "" }).totals).toMatchObject({ subtotal: 800, total: 840 });
  });

  it("charges no GST under composition or without registration", () => {
    expect(gstBill({ rows, choice: "composition", included: false, discountPercent: "" }).totals).toMatchObject({ total: 840, tax: { amount: 0 } });
    expect(gstBill({ rows, choice: "none", included: false, discountPercent: "10" }).totals.total).toBe(756);
  });

  it("makes a QR code only from web links", () => {
    expect(menuLink("example.com/menu")).toBe("https://example.com/menu");
    expect(menuLink(" http://example.com ")).toBe("http://example.com/");
    for (const bad of ["", "my menu", "menu", "javascript:alert(1)", "ftp://a.com"]) expect(menuLink(bad)).toBe("");
  });
});
