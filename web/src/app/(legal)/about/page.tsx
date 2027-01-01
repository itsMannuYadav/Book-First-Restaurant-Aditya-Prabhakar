import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { ADD_ONS, ADD_ON_KEYS, formatRupees } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";
import { pageMetadata } from "@/lib/seo/metadata";
import { StructuredData, aboutGraph } from "@/lib/seo/structured-data";

export const metadata = pageMetadata(ROUTES.about);

export default function AboutPage() {
  return (
    <LegalPage path={ROUTES.about} title={`About ${BRAND.name}`} intro={`${BRAND.name} helps restaurants and cafés in India show their menu by QR code and run their counter from a phone.`}>
      <StructuredData graph={aboutGraph()} />
      <h2>What you get</h2>
      <ul>
        <li>Free: a QR menu with no dish limit, photos, themes, 10 Indian languages and veg filters.</li>
        <li>
          Paid extras for those who want them: {ADD_ON_KEYS.map((key) => `${ADD_ONS[key].name.toLowerCase().replace("gst", "GST")} (${formatRupees(ADD_ONS[key].monthly)} a month)`).join(", ")}.
        </li>
      </ul>
      <p>
        See <Link href={ROUTES.pricing}>plans and prices</Link>, or try the{" "}
        <Link href={ROUTES.ownerDemo}>sample dashboard</Link> without an account.
      </p>
      <h2>Who it suits</h2>
      <p>Cafés, dhabas, food stalls and small to middle-sized restaurants that want a good menu on guests’ phones and simple billing.</p>
      <h2>What it doesn’t do</h2>
      <ul>
        <li>Zomato and Swiggy orders don’t come in by themselves. Staff key them in, which is slow if you get dozens a day.</li>
        <li>Stock keeping is basic. A large kitchen or a bar will want more.</li>
        <li>On iPhones, bills print through the phone’s own print window, not straight to a Bluetooth receipt printer.</li>
        <li>We check every new restaurant by hand, so a new menu doesn’t go live the same second you sign up.</li>
      </ul>
      <h2>Who makes it</h2>
      <p>
        {BRAND.name} is made and run by <a href={BUSINESS.website}>{BUSINESS.legalName}</a>, a software team based in Lucknow, Uttar Pradesh. The
        same team writes our <Link href={ROUTES.guides}>tools and guides</Link>. We link to the official rules we relied on and show the date we
        last updated each page. Found a mistake? <Link href={ROUTES.contact}>Tell us</Link> and we will fix it.
      </p>
    </LegalPage>
  );
}
