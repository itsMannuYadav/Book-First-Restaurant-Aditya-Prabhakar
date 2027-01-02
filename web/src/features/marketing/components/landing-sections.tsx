import Link from "next/link";
import { Plus } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { LEGAL_LINKS } from "@/features/legal/legal-page";
import { ComparisonTable } from "@/features/marketing/components/comparison-table";
import { FeatureShowcase } from "@/features/marketing/components/feature-showcase";
import { FinalCta } from "@/features/marketing/components/final-cta";
import { HowItWorksDemo } from "@/features/marketing/components/how-it-works-demo";
import { FAQS } from "@/features/marketing/content";
import { PricingBasket } from "@/features/plan/components/pricing-basket";

function SectionHeading({
  eyebrow,
  title,
  body,
  id,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  id: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold tracking-[0.2em] text-[#c4a35a] uppercase">
        {eyebrow}
      </p>
      <h2
        id={id}
        className="mt-3 font-[family-name:var(--font-serif-display)] text-3xl leading-tight font-bold tracking-tight text-[#f4efe6] sm:text-4xl"
      >
        {title}
      </h2>
      {body ? (
        <p className="mt-4 text-base leading-relaxed text-[#9d9486]">{body}</p>
      ) : null}
    </div>
  );
}

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading
          id="features-title"
          eyebrow="Why restaurants switch"
          title="Everything a paper menu can’t do"
          body="Don’t read about it. Tap one and try it."
        />
        <FeatureShowcase />
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading
          id="how-title"
          eyebrow="How it works"
          title="From sign-up to QR on your tables"
          body="Try it here: name it, pick some dishes, see it on a table."
        />
        <HowItWorksDemo />
      </div>
    </section>
  );
}

export function ComparisonSection() {
  return (
    <section
      aria-labelledby="compare-title"
      className="border-t border-white/[0.06] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeading
          id="compare-title"
          eyebrow="Compare"
          title="Not just a PDF behind a QR code"
          body="A PDF is hard to read on a phone and goes stale the day prices change. A live menu doesn’t."
        />
        <ComparisonTable />
      </div>
    </section>
  );
}

export function PlansSection() {
  return (
    <section
      id="plans"
      aria-labelledby="plans-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading
          id="plans-title"
          eyebrow="Pricing"
          title="Your QR menu is free. Pay only for what you add."
          body="Fill your basket with just the add-ons your restaurant needs — try each one free for 14 days. No packages, no paying for features you’ll never use."
        />
        <div className="mt-12 rounded-[2rem] bg-[#f3efe7] p-4 text-left sm:p-6">
          <PricingBasket signupHref={ROUTES.signup} />
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeading
          id="faq-title"
          eyebrow="FAQ"
          title="Questions owners ask us"
          body="Tap a question to see its answer."
        />
        <div className="mm-faq mt-10 space-y-2.5">
          {FAQS.map((faq, i) => (
            // The first one starts open, so it's clear the rest open too.
            <details
              key={faq.q}
              open={i === 0}
              className="group rounded-2xl border border-white/[0.09] bg-white/[0.03] px-5 transition-colors open:border-[#e6c875]/45 open:bg-[#e6c875]/[0.07] hover:border-[#e6c875]/45"
            >
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 text-left font-semibold text-[#f4efe6] outline-none focus-visible:text-[#e6c875] [&::-webkit-details-marker]:hidden">
                {faq.q}
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e6c875] text-[#14110e] transition-transform duration-300 group-open:rotate-45"
                >
                  <Plus className="size-5" strokeWidth={2.5} />
                </span>
              </summary>
              <p className="pb-5 text-[15px] leading-relaxed text-[#b8af9f]">{faq.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCtaSection() {
  return (
    <section className="border-t border-white/[0.06] py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-6">
        <FinalCta />
      </div>
    </section>
  );
}

const FOOTER_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#plans", label: "Plans" },
  { href: "#faq", label: "FAQ" },
  { href: ROUTES.publicMenu(DEMO_MENU_SLUG), label: "Sample menu" },
  { href: ROUTES.ownerDemo, label: "Sample dashboard" },
  { href: ROUTES.toolGst, label: "GST calculator" },
  { href: ROUTES.guideKot, label: "KOT maker" },
  { href: ROUTES.guideQrMenu, label: "QR code menu guide" },
  { href: ROUTES.toolMenuHindi, label: "हिंदी मेन्यू लिस्ट" },
];

export function LandingFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-white/[0.06] py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <BrandLogo className="h-12 text-[#f4efe6]" />
          <p className="mt-2 text-sm text-[#9d9486]">{BRAND.tagline}.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm sm:grid-cols-3">
            {FOOTER_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  className="text-[#9d9486] transition-colors hover:text-[#f4efe6]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <nav aria-label="Policies" className="mx-auto mt-10 max-w-6xl px-6">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#9d9486]">
          {LEGAL_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="transition-colors hover:text-[#f4efe6]">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mx-auto mt-4 max-w-6xl px-6 text-xs text-[#6f685d]">
        © {year} {BRAND.name}, a product of{" "}
        <a href={BUSINESS.website} className="underline underline-offset-2 hover:text-[#f4efe6]">
          {BUSINESS.legalName}
        </a>
        . Support:{" "}
        <a href={`mailto:${BUSINESS.email}`} className="underline underline-offset-2 hover:text-[#f4efe6]">
          {BUSINESS.email}
        </a>
        . All rights reserved.
      </p>
    </footer>
  );
}
