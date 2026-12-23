import type { Metadata } from "next";
import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata: Metadata = { title: "Contact us", alternates: { canonical: ROUTES.contact } };

export default function ContactPage() {
  return (
    <LegalPage title="Contact us" intro="Questions, complaints, payment problems and requests about your data all come to us here. We aim to reply within two working days.">
      <ul>
        <li>
          Name: {BRAND.name}, a product of <a href={BUSINESS.website}>{BUSINESS.legalName}</a>
        </li>
        <li>
          Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
        </li>
        {BUSINESS.phone ? (
          <li>
            Phone: <a href={`tel:${BUSINESS.phone.replace(/\s/g, "")}`}>{BUSINESS.phone}</a>
          </li>
        ) : null}
        <li>Address: {BUSINESS.address}</li>
      </ul>
      <h2>Guests of a restaurant</h2>
      <p>
        For anything about your food, your bill or a payment to a restaurant, please speak to that
        restaurant first. It takes the money, not us.
      </p>
    </LegalPage>
  );
}
