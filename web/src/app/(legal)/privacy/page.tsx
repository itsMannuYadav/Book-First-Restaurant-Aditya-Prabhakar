import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";
import { ROUTES } from "@/constants/routes";
import { LegalPage } from "@/features/legal/legal-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata(ROUTES.privacy);

export default function PrivacyPage() {
  return (
    <LegalPage path={ROUTES.privacy}
      title="Privacy policy"
      intro={<>What {BRAND.name}, run by {BUSINESS.legalName}, collects, why, and who else handles it.</>}
    >
      <h2>Restaurant owners and staff</h2>
      <ul>
        <li>Your name and email, and your restaurant’s name, address, phone numbers, GSTIN, FSSAI number and payment details you enter.</li>
        <li>Your menu, photos, orders, bills and other records you make with the service.</li>
        <li>Staff names and roles. PINs are stored only in scrambled form.</li>
      </ul>
      <h2>Guests of a restaurant</h2>
      <ul>
        <li>Opening a menu needs no account. We count views, without names.</li>
        <li>An order holds its dishes, table and any note, name or phone number you give. A number you type for your bill is also remembered in your own browser, so you needn’t type it again. Ordering with the box empty clears it.</li>
        <li>If a restaurant checks that you are there before taking an order, your location is read with your permission and saved with that order.</li>
        <li>Ratings and comments you choose to send.</li>
      </ul>
      <p>
        The restaurant decides what it does with its guests’ details, and we handle them for it. To
        have yours removed, ask the restaurant, or write to us.
      </p>
      <h2>Why we use it</h2>
      <p>
        To run the service you asked for, take payment, prevent abuse and help you when something goes
        wrong. We do not sell personal data or show advertising.
      </p>
      <h2>Who else handles it</h2>
      <ul>
        <li>Supabase (database, sign-in and photo storage) and Vercel (hosting).</li>
        <li>Google, if you sign in with Google.</li>
        <li>Razorpay, for online payments. Card and UPI details are entered with Razorpay and do not reach us.</li>
        <li>Anthropic, when an owner scans a printed menu or asks for translation.</li>
        <li>Resend, for reports an owner asks for by email, and reminders before an owner’s trial or offer ends. Every reminder has a link to stop them.</li>
        <li>Meta (WhatsApp), only for owners who ask for account updates on WhatsApp: payment receipts, and a note before a trial or paid time ends. Also for guests who agree to get their bill on WhatsApp, by telling staff or typing their number after ordering: their number, the bill number, amount and date, and a private link to the bill. Reply STOP to get no more.</li>
        <li>UrbanPiper, when an owner connects Zomato or Swiggy orders.</li>
      </ul>
      <p>Some of these keep data outside India. We also disclose data when the law requires it.</p>
      <h2>On your device</h2>
      <p>
        We use a sign-in cookie and your browser’s storage to keep you signed in, remember your
        choices and keep working when the internet drops. We use no advertising or tracking cookies.
      </p>
      <p>
        On our own pages, such as the home page and the guides, Vercel Web Analytics counts visits
        without cookies and without naming you. It does not run on restaurants’ menus or inside your
        account.
      </p>
      <h2>Keeping and deleting</h2>
      <p>
        We keep data while the account is open. Ask us to delete it and we will, except for records
        such as invoices that the law requires to be kept.
      </p>
      <h2>Your choices</h2>
      <p>
        You can ask to see, correct or delete your data, withdraw consent, or complain, through{" "}
        <Link href={ROUTES.contact}>Contact us</Link>.
      </p>
    </LegalPage>
  );
}
