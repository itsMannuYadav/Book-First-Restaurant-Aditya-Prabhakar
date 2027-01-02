import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { ADD_ONS, ADD_ON_KEYS, FREE_MENU_FEATURES, TRIAL_DAYS, HALF_YEAR_MONTHS, HALF_YEAR_MONTHS_CHARGED, basketDiscountRate, formatRupees, quoteBasket } from "@/constants/plan";
import { OFFER_RULES } from "@/constants/offers";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata(ROUTES.pricing);

const percent = (count: number) => `${basketDiscountRate(count) * 100}%`;

export default function PricingPage() {
  return (
    <LegalPage path={ROUTES.pricing} title="Pricing" intro={`The QR menu is free. Restaurants pay only for the extras they pick, in Indian rupees. Each extra can be tried free for ${TRIAL_DAYS} days.`}>
      <h2>Free QR menu: {formatRupees(0)}</h2>
      <ul>
        {FREE_MENU_FEATURES.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      {ADD_ON_KEYS.map((key) => (
        <section key={key}>
          <h2>
            {ADD_ONS[key].name}: {formatRupees(ADD_ONS[key].monthly)} a month
          </h2>
          <p>Or {formatRupees(quoteBasket([key], "halfyear").total)} for {HALF_YEAR_MONTHS} months.</p>
          <ul>
            {ADD_ONS[key].features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </section>
      ))}
      <h2>Discounts</h2>
      <ul>
        <li>Pay for {HALF_YEAR_MONTHS} months and you are charged for {HALF_YEAR_MONTHS_CHARGED}.</li>
        <li>Take two extras together for {percent(2)} off, or all three for {percent(3)} off.</li>
        <li>
          All three together: {formatRupees(quoteBasket(ADD_ON_KEYS, "monthly").total)} a month, or{" "}
          {formatRupees(quoteBasket(ADD_ON_KEYS, "halfyear").total)} for {HALF_YEAR_MONTHS} months. Without the discounts,
          those {HALF_YEAR_MONTHS} months cost {formatRupees(quoteBasket(ADD_ON_KEYS, "halfyear").full)}, so you save{" "}
          {quoteBasket(ADD_ON_KEYS, "halfyear").percentOff}%.
        </li>
      </ul>
      <h2>Offers on your first payment</h2>
      <ul>
        {OFFER_RULES.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <p>
        You get one offer, once, on top of the discounts above. Your Plan page shows the offer you
        have now and when it ends.
      </p>
      <h2>Paying</h2>
      <p>
        You pay in advance from the Plan page in your {BRAND.name} account, and see the full amount
        before you pay. Pay early and you never lose your free days: your paid time starts only after
        your {TRIAL_DAYS}-day trial ends. Nothing renews on its own. See{" "}
        <Link href={ROUTES.refunds}>Refunds and cancellation</Link>, or{" "}
        <Link href={ROUTES.signup}>create a free account</Link>.
      </p>
    </LegalPage>
  );
}
