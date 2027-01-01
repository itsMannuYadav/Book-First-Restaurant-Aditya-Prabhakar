import Link from "next/link";
import { Check } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { LandingMenuPreview } from "@/features/marketing/components/landing-menu-preview";
import {
  ComparisonSection,
  FaqSection,
  FeaturesSection,
  FinalCtaSection,
  HowItWorksSection,
  LandingFooter,
  PlansSection,
} from "@/features/marketing/components/landing-sections";
import { getHeroMenu } from "@/features/marketing/lib/hero-menu";
import { HERO_TRUST_POINTS } from "@/features/marketing/content";
import { TouchSounds } from "@/lib/sounds/touch-sounds";
import { pageMetadata } from "@/lib/seo/metadata";
import { StructuredData, homeGraph } from "@/lib/seo/structured-data";
import { VisitCounter } from "@/lib/seo/visit-counter";
import { cn } from "@/lib/utils";

export const metadata = pageMetadata(ROUTES.home);

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#plans", label: "Plans" },
  { href: "#faq", label: "FAQ" },
  { href: ROUTES.guides, label: "Guides" },
];

export default function HomePage() {
  return (
    <div
      className="relative flex min-h-screen flex-col bg-[#11100e] text-[#f4efe6]"
      // `clip` (not `hidden`) trims the hero glow without breaking the sticky header.
      style={{ overflowX: "clip" }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[900px]"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 85% 20%, rgba(212,175,55,0.18), transparent 55%), radial-gradient(ellipse 45% 40% at 10% 90%, rgba(255,245,220,0.06), transparent 50%), linear-gradient(160deg, #0d0c0b 0%, #171511 48%, #11100e 100%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.035]"
        aria-hidden
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      <StructuredData graph={homeGraph()} />
      <VisitCounter />
      <TouchSounds />
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#11100e]/80 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link
            href={ROUTES.home}
            className="text-[#f4efe6]"
          >
            <BrandLogo className="h-9 max-[359px]:h-7 sm:h-10" />
          </Link>
          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center gap-7 text-sm text-[#b8af9f]">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="transition-colors hover:text-[#f4efe6]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2 max-[359px]:gap-0">
            <Link
              href={ROUTES.login}
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "text-[#f4efe6] hover:bg-white/10 hover:text-white max-[359px]:px-2",
              )}
            >
              Sign in
            </Link>
            <Link
              href={ROUTES.signup}
              className={cn(
                buttonVariants(),
                "bg-[#e6c875] text-[#14110e] hover:bg-[#f0d78a] max-[359px]:px-3",
              )}
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pt-12 pb-20 md:grid-cols-[1.1fr_0.9fr] md:gap-8 lg:min-h-[calc(100vh-73px)] lg:py-10">
          <section className="max-w-xl min-w-0">
            <p className="bf-fade-up inline-flex items-center gap-2 rounded-full border border-[#e6c875]/25 bg-[#e6c875]/[0.07] px-3 py-1 text-xs font-medium text-[#e6c875]">
              Free QR code menu for restaurants & cafés
            </p>
            <h1 className="bf-fade-up-delay-1 mt-6 font-[family-name:var(--font-serif-display)] text-[clamp(1.75rem,8.8vw,3.4rem)] leading-[1.08] font-bold tracking-tight whitespace-nowrap md:text-[clamp(2.1rem,4.6vw,3.7rem)]">
              <span className="block">A menu guests</span>{" "}
              <span className="block">
                <span className="bf-gold-text">love to open</span>.
              </span>{" "}
              <span className="block">Updated in seconds.</span>
            </h1>
            <p className="bf-fade-up-delay-2 mt-6 max-w-md text-lg leading-relaxed text-[#b8af9f]">
              Put a beautiful digital menu on every table — in your guests’
              language, with dish videos. Change prices, hide sold-out dishes
              and take table orders without ever reprinting.
            </p>
            <div className="bf-fade-up-delay-3 mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href={ROUTES.signup}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-12 bg-[#e6c875] px-6 text-base text-[#14110e] hover:bg-[#f0d78a]",
                )}
              >
                Create your menu free
              </Link>
              <Link
                href={ROUTES.publicMenu(DEMO_MENU_SLUG)}
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  "h-12 border-white/20 bg-transparent px-6 text-base text-[#f4efe6] hover:bg-white/10 hover:text-white",
                )}
              >
                See a live menu
              </Link>
            </div>
            <ul className="bf-fade-up-delay-3 mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#9d9486]">
              {HERO_TRUST_POINTS.map((point) => (
                <li key={point} className="flex items-center gap-1.5">
                  <Check className="size-4 text-[#e6c875]" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
          </section>

          <LandingMenuPreview {...getHeroMenu()} />
        </div>

        <FeaturesSection />
        <HowItWorksSection />
        <ComparisonSection />
        <PlansSection />
        <FaqSection />
        <FinalCtaSection />
      </main>

      <div className="relative z-10">
        <LandingFooter />
      </div>
    </div>
  );
}
