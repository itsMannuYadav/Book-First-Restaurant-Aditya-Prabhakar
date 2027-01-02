import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { ADD_ONS, ADD_ON_KEYS, FREE_MENU_FEATURES, HALF_YEAR_MONTHS, HALF_YEAR_MONTHS_CHARGED, SHELF_KEYS, SHELVES, TRIAL_DAYS, basketDiscountRate, formatRupees, quoteBasket, shelfKeys } from "@/constants/plan";
import { OFFER_RULES } from "@/constants/offers";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata(ROUTES.pricing);

const DAILY = shelfKeys("daily");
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
      {SHELF_KEYS.map((shelf) => (
        <section key={shelf}>
          <h2>{SHELVES[shelf].name}</h2>
          <p>{SHELVES[shelf].title}. {SHELVES[shelf].note}</p>
          {shelfKeys(shelf).map((key) => {
            const { name, monthly, features, needs } = ADD_ONS[key];
            return (
              <section key={key}>
                <h3>
                  {name}: {formatRupees(monthly)} a month
                </h3>
                <p>
                  Or {formatRupees(quoteBasket([key], "halfyear").total)} for {HALF_YEAR_MONTHS} months.
                  {needs ? ` Works together with ${ADD_ONS[needs].name}.` : null}
                </p>
                <ul>
                  {features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </section>
      ))}
      <h2>Discounts</h2>
      <ul>
        <li>Pay for {HALF_YEAR_MONTHS_CHARGED} months and get {HALF_YEAR_MONTHS}.</li>
        <li>Any two extras together are {percent(2)} off. Any three or more are {percent(3)} off. Extras you already pay for count.</li>
        <li>
          All of {SHELVES.daily.name}: {formatRupees(quoteBasket(DAILY, "monthly").total)} a month, or{" "}
          {formatRupees(quoteBasket(DAILY, "halfyear").total)} for {HALF_YEAR_MONTHS} months. Without the discounts,
          those {HALF_YEAR_MONTHS} months cost {formatRupees(quoteBasket(DAILY, "halfyear").full)}, so you save{" "}
          {quoteBasket(DAILY, "halfyear").percentOff}%.
        </li>
        <li>
          All {ADD_ON_KEYS.length} extras: {formatRupees(quoteBasket(ADD_ON_KEYS, "monthly").total)} a month, or{" "}
          {formatRupees(quoteBasket(ADD_ON_KEYS, "halfyear").total)} for {HALF_YEAR_MONTHS} months.
        </li>
      </ul>
      <h2>One date for everything</h2>
      <p>
        All your extras end on the same day. Add one later and you pay only for the days until that
        day.
      </p>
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
