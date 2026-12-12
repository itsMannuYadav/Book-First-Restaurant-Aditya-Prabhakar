import Link from "next/link";
import { ArrowRight, Check, ChevronDown, Minus, X } from "lucide-react";
import { BRAND } from "@/constants/brand";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import {
  COMPARISON,
  FAQS,
  FEATURES,
  PLANS,
  STEPS,
  type ComparisonValue,
} from "@/features/marketing/content";
import { cn } from "@/lib/utils";

const goldCta =
  "bg-[#e6c875] text-[#14110e] hover:bg-[#f0d78a] focus-visible:ring-[#e6c875]/50";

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
      className="scroll-mt-24 border-t border-white/[0.06] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading
          id="features-title"
          eyebrow="Why restaurants switch"
          title="Everything a paper menu can’t do"
          body="Built for owners who care how their menu looks — and don’t have time to fight software."
        />
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li
              key={title}
              className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 transition-colors hover:border-[#e6c875]/30 hover:bg-white/[0.05]"
            >
              <div className="flex size-11 items-center justify-center rounded-2xl bg-[#e6c875]/10 text-[#e6c875]">
                <Icon className="size-5" aria-hidden />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-[#f4efe6]">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#9d9486]">
                {body}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading
          id="how-title"
          eyebrow="How it works"
          title="From sign-up to QR on your tables"
        />
        <ol className="mt-14 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative">
              <div className="flex items-center gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-[#e6c875]/40 font-[family-name:var(--font-serif-display)] text-lg font-bold text-[#e6c875]">
                  {index + 1}
                </span>
                {index < STEPS.length - 1 ? (
                  <span
                    className="hidden h-px flex-1 bg-gradient-to-r from-[#e6c875]/40 to-transparent md:block"
                    aria-hidden
                  />
                ) : null}
              </div>
              <h3 className="mt-5 text-lg font-semibold text-[#f4efe6]">
                {step.title}
              </h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#9d9486]">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ComparisonCell({ value }: { value: ComparisonValue }) {
  if (value === true) {
    return (
      <>
        <Check className="mx-auto size-5 text-[#e6c875]" aria-hidden />
        <span className="sr-only">Yes</span>
      </>
    );
  }
  if (value === "partial") {
    return (
      <>
        <Minus className="mx-auto size-5 text-[#9d9486]" aria-hidden />
        <span className="sr-only">Partly</span>
      </>
    );
  }
  return (
    <>
      <X className="mx-auto size-5 text-white/25" aria-hidden />
      <span className="sr-only">No</span>
    </>
  );
}

export function ComparisonSection() {
  const lastCol = COMPARISON.columns.length - 1;
  return (
    <section
      aria-labelledby="compare-title"
      className="border-t border-white/[0.06] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeading
          id="compare-title"
          eyebrow="Compare"
          title="Not just a PDF behind a QR code"
          body="A PDF is hard to read on a phone and goes stale the day prices change. A live menu doesn’t."
        />
        <div className="mt-12 overflow-x-auto rounded-3xl border border-white/[0.08] bg-white/[0.02]">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">
              Printed menu versus PDF menu versus {BRAND.name}
            </caption>
            <thead>
              <tr className="border-b border-white/[0.08]">
                <th scope="col" className="px-5 py-4 text-left font-medium text-[#9d9486]">
                  <span className="sr-only">Feature</span>
                </th>
                {COMPARISON.columns.map((col, i) => (
                  <th
                    key={col}
                    scope="col"
                    className={cn(
                      "px-4 py-4 text-center font-semibold",
                      i === lastCol
                        ? "bg-[#e6c875]/[0.08] text-[#e6c875]"
                        : "text-[#d9d0c0]",
                    )}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARISON.rows.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-white/[0.05] last:border-0"
                >
                  <th
                    scope="row"
                    className="px-5 py-3.5 text-left font-normal text-[#d9d0c0]"
                  >
                    {row.label}
                  </th>
                  {row.values.map((value, i) => (
                    <td
                      key={i}
                      className={cn(
                        "px-4 py-3.5 text-center",
                        i === lastCol && "bg-[#e6c875]/[0.08]",
                      )}
                    >
                      <ComparisonCell value={value} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function PlansSection() {
  return (
    <section
      id="plans"
      aria-labelledby="plans-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading
          id="plans-title"
          eyebrow="Plans"
          title="Start with a menu. Grow into orders and billing."
          body="Sign up free and build your menu today. Your plan is set up with you when your account is approved."
        />
        <ul className="mt-14 grid gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <li
              key={plan.name}
              className={cn(
                "relative flex flex-col rounded-3xl border p-7",
                plan.highlighted
                  ? "border-[#e6c875]/50 bg-gradient-to-b from-[#e6c875]/[0.1] to-white/[0.02] shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
                  : "border-white/[0.08] bg-white/[0.03]",
              )}
            >
              {plan.highlighted ? (
                <span className="absolute -top-3 left-7 rounded-full bg-[#e6c875] px-3 py-1 text-xs font-semibold text-[#14110e]">
                  Recommended
                </span>
              ) : null}
              <h3 className="font-[family-name:var(--font-serif-display)] text-2xl font-bold text-[#f4efe6]">
                {plan.name}
              </h3>
              <p className="mt-2 text-sm text-[#9d9486]">{plan.summary}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-3 text-sm text-[#d9d0c0]"
                  >
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-[#e6c875]"
                      aria-hidden
                    />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href={ROUTES.signup}
                className={cn(
                  buttonVariants({
                    size: "lg",
                    variant: plan.highlighted ? "default" : "outline",
                  }),
                  "mt-8 w-full",
                  plan.highlighted
                    ? goldCta
                    : "border-white/20 bg-transparent text-[#f4efe6] hover:bg-white/10 hover:text-white",
                )}
              >
                Start free
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="scroll-mt-24 border-t border-white/[0.06] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeading
          id="faq-title"
          eyebrow="FAQ"
          title="Questions owners ask us"
        />
        <div className="mt-12 divide-y divide-white/[0.08] rounded-3xl border border-white/[0.08] bg-white/[0.02]">
          {FAQS.map((faq) => (
            <details key={faq.q} className="group px-6 py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-medium text-[#f4efe6] outline-none focus-visible:text-[#e6c875] [&::-webkit-details-marker]:hidden">
                {faq.q}
                <ChevronDown
                  className="size-5 shrink-0 text-[#9d9486] transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="pb-5 text-sm leading-relaxed text-[#9d9486]">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCtaSection() {
  return (
    <section className="border-t border-white/[0.06] py-20 sm:py-24">
      <div className="mx-auto max-w-4xl px-6">
        <div className="relative overflow-hidden rounded-[2rem] border border-[#e6c875]/25 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.22),transparent_65%)] px-6 py-14 text-center sm:px-12">
          <h2 className="font-[family-name:var(--font-serif-display)] text-3xl leading-tight font-bold text-[#f4efe6] sm:text-4xl">
            Your next guest could be reading your new menu tonight.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-[#9d9486]">
            Build your menu for free. No credit card, no app for your guests.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href={ROUTES.signup}
              className={cn(buttonVariants({ size: "lg" }), "gap-2 px-6", goldCta)}
            >
              Create your menu free
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href={ROUTES.publicMenu(DEMO_MENU_SLUG)}
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "border-white/20 bg-transparent px-6 text-[#f4efe6] hover:bg-white/10 hover:text-white",
              )}
            >
              See a live menu
            </Link>
          </div>
        </div>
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
];

export function LandingFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-white/[0.06] py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <p className="font-[family-name:var(--font-serif-display)] text-xl font-bold text-[#f4efe6]">
            {BRAND.name}
          </p>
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
      <p className="mx-auto mt-10 max-w-6xl px-6 text-xs text-[#6f685d]">
        © {year} {BRAND.name}. All rights reserved.
      </p>
    </footer>
  );
}
