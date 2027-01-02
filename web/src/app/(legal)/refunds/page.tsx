import Link from "next/link";
import { TRIAL_DAYS } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata(ROUTES.refunds);

export default function RefundsPage() {
  return (
    <LegalPage path={ROUTES.refunds} title="Refunds and cancellation" intro={`This covers what restaurant owners pay us for paid extras. Try any extra free for ${TRIAL_DAYS} days before you pay.`}>
      <h2>Cancelling</h2>
      <p>
        There is no automatic renewal, so to cancel you simply do not pay again. The extra keeps
        working until the paid time ends.
      </p>
      <h2>Refunds</h2>
      <p>We refund a payment in full when:</p>
      <ul>
        <li>you were charged twice, or charged the wrong amount (we refund the extra);</li>
        <li>money left your account but the extra did not switch on, and we cannot switch it on;</li>
        <li>you ask within 7 days of your first payment for an extra;</li>
        <li>you ask within 7 days of buying a pack of WhatsApp messages, and none of it is used.</li>
      </ul>
      <p>Otherwise, time already paid for is not refunded, including unused months of a 6-month plan.</p>
      <h2>How to ask</h2>
      <p>
        Write to us through <Link href={ROUTES.contact}>Contact us</Link> with your account email and
        the payment ID. Approved refunds go back the way you paid, and reach you within 5 to 7 working
        days.
      </p>
      <h2>Payments to a restaurant</h2>
      <p>Money a guest pays a restaurant goes to that restaurant. Ask the restaurant for a refund.</p>
    </LegalPage>
  );
}
