import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata: Metadata = { title: "Shipping and delivery", alternates: { canonical: ROUTES.shipping } };

export default function ShippingPage() {
  return (
    <LegalPage title="Shipping and delivery" intro={`${BRAND.name} is an online service. We do not ship any physical goods, and there are no shipping charges.`}>
      <h2>When you get what you paid for</h2>
      <p>
        A paid extra switches on in your account as soon as your payment is confirmed. This usually
        takes a few seconds. It can take longer if your bank is slow to confirm.
      </p>
      <h2>If it does not switch on</h2>
      <p>
        Write to us through <Link href={ROUTES.contact}>Contact us</Link> with your account email and
        the payment ID. We will switch it on or refund you, as set out in{" "}
        <Link href={ROUTES.refunds}>Refunds and cancellation</Link>.
      </p>
      <h2>Food orders</h2>
      <p>Food ordered from a restaurant’s menu is prepared and handed over by that restaurant, not by us.</p>
    </LegalPage>
  );
}
