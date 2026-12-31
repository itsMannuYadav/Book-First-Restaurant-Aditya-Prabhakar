import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata: Metadata = { title: "About us", alternates: { canonical: ROUTES.about } };

export default function AboutPage() {
  return (
    <LegalPage title="About us" intro={`${BRAND.name} helps restaurants and cafés in India show their menu by QR code and run their counter from a phone.`}>
      <h2>What we offer</h2>
      <ul>
        <li>A QR menu with photos, themes and Indian languages, free of charge.</li>
        <li>Paid extras for those who want them: table ordering, GST billing and staff logins.</li>
      </ul>
      <p>
        See <Link href={ROUTES.pricing}>plans and prices</Link>, or try the{" "}
        <Link href={ROUTES.ownerDemo}>sample dashboard</Link>.
      </p>
      <h2>Who runs it</h2>
      <p>
        {BRAND.name} is a product of <a href={BUSINESS.website}>{BUSINESS.legalName}</a>, based in Lucknow. To reach us, see{" "}
        <Link href={ROUTES.contact}>Contact us</Link>.
      </p>
    </LegalPage>
  );
}
