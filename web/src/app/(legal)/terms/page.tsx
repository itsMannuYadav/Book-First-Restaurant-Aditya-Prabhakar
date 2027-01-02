import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { ADD_ONS, ADD_ON_KEYS, TRIAL_DAYS, formatRupees } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata(ROUTES.terms);

export default function TermsPage() {
  return (
    <LegalPage path={ROUTES.terms}
      title="Terms and conditions"
      intro={<>These terms are between you and {BUSINESS.legalName}, who runs {BRAND.name}. By creating an account or using the service you agree to them.</>}
    >
      <h2>Your account</h2>
      <ul>
        <li>Give correct details, and keep your password and staff PINs private.</li>
        <li>You answer for what you and your staff do with your account.</li>
        <li>We may ask to check a restaurant before its menu goes live.</li>
      </ul>
      <h2>Your restaurant’s content</h2>
      <p>
        Your menu, photos and records stay yours. You allow us to store and show them to run the
        service. Only add what you have the right to use. You are responsible for correct prices,
        food and allergen details, taxes, GST invoices, licences and your guests’ data.
      </p>
      <h2>Plans and payment</h2>
      <p>
        The QR menu is free. Each paid extra can be tried free for {TRIAL_DAYS} days. Prices per
        month:
      </p>
      <ul>
        {ADD_ON_KEYS.map((key) => (
          <li key={key}>
            {ADD_ONS[key].name}: {formatRupees(ADD_ONS[key].monthly)}
            {key === "branches" ? " for each restaurant after the first" : null}
            {ADD_ONS[key].needs ? `, works together with ${ADD_ONS[ADD_ONS[key].needs].name}` : null}
          </li>
        ))}
      </ul>
      <p>
        Discounts for paying 6 months at once or taking several extras, and offers on a first payment, are shown under{" "}
        <Link href={ROUTES.pricing}>Pricing</Link>. An offer ends at the time shown on your Plan page and
        can be used once.
        Any tax that applies is shown before you pay. You pay in advance through the payment link or
        checkout we give you. Paying early never costs you free days: paid time starts after the
        {" "}{TRIAL_DAYS}-day trial of that extra ends, even if you pay before starting the trial. If you renew
        early, the new time starts when the time you already paid for ends. An extra you add later ends on the same day
        as the rest, and costs only the days until then. Nothing is charged again on its own: when the paid time ends, the extra
        switches off until you pay again, and your free menu stays. We may change prices, but not for
        time you have already paid for. Cancelling and refunds are covered in{" "}
        <Link href={ROUTES.refunds}>Refunds and cancellation</Link>.
      </p>
      <p>
        Where your Plan page offers sending bills to guests on WhatsApp, it shows how many messages are
        free and the price of a pack. Packs do not expire, but work only while you have table ordering or
        GST billing. Send a bill only to a guest who agreed to get it.
      </p>
      <h2>Payments from guests</h2>
      <p>
        A restaurant may take payments from its guests through its own Razorpay or UPI account. That
        money goes to the restaurant, never to us, and any refund is between the guest and the
        restaurant.
      </p>
      <h2>Fair use</h2>
      <p>
        Do not use the service for anything unlawful or misleading, try to get into other people’s
        accounts or data, or overload or copy the service. We may suspend an account that does.
      </p>
      <h2>Availability</h2>
      <p>
        We work to keep the service running, but it can be interrupted, including by the internet or
        the companies we rely on. Keep a way to take orders and bill if it is down, and keep your own
        copy of records you must by law keep.
      </p>
      <h2>Limits on our liability</h2>
      <p>
        As far as the law allows, we are not liable for lost profit or other indirect loss, and our
        total liability to you is limited to what you paid us in the three months before the problem.
      </p>
      <h2>Ending</h2>
      <p>You may stop at any time. Ask us to delete your account and we will, except for records the law requires us to keep.</p>
      <h2>Law and changes</h2>
      <p>
        Indian law applies, and disputes go to the courts of {BUSINESS.courtCity}. If
        we change these terms in a way that matters, we will tell account owners first.
      </p>
    </LegalPage>
  );
}
