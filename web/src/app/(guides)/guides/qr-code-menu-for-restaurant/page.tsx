import Link from "next/link";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { GuidePage, GuideTable } from "@/features/guides/guide-page";
import { QrMaker } from "@/features/guides/qr-maker";
import { QR_GUIDE_LANGUAGES } from "@/lib/seo/languages";
import { pageMetadata } from "@/lib/seo/metadata";
import { articleGraph } from "@/lib/seo/structured-data";

const PATH = ROUTES.guideQrMenu;
const TITLE = "How to make a QR code menu for your restaurant";

export const metadata = pageMetadata(PATH, { languages: QR_GUIDE_LANGUAGES, article: true });

export default function QrMenuGuide() {
  return (
    <GuidePage
      path={PATH}
      crumb="QR code menu"
      title={TITLE}
      graph={[articleGraph({ path: PATH, headline: TITLE, published: "2027-01-01" })]}
      intro={
        <p>
          Put your menu online, copy its link, turn the link into a QR code, and print the code for your tables. You can do all of it
          free. What matters most is <strong>where the menu lives</strong>, because that decides how easy it is to read and to change.
        </p>
      }
    >
      <p>
        यह गाइड <Link href={ROUTES.guideQrMenuHindi} lang="hi" hrefLang="hi-IN">हिंदी में पढ़ें</Link>.
      </p>

      <h2>Three ways to do it</h2>
      <GuideTable label="Three ways to make a QR code menu">
        <thead>
          <tr>
            <th scope="col">Where the menu lives</th>
            <th scope="col">Cost</th>
            <th scope="col">Good for</th>
            <th scope="col">The catch</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">A PDF or photo on Google Drive</th>
            <td>Free</td>
            <td>A short menu that rarely changes</td>
            <td>Guests pinch and zoom to read it. Every price change means a new file.</td>
          </tr>
          <tr>
            <th scope="row">A page on your own website</th>
            <td>Whatever your website costs</td>
            <td>Restaurants that already have a site</td>
            <td>Someone has to edit the site when a dish runs out.</td>
          </tr>
          <tr>
            <th scope="row">A menu app, such as My Menu</th>
            <td>Ours is free; others vary</td>
            <td>Prices or dishes that change often</td>
            <td>You type your dishes in once, and a new account waits for our approval before the menu goes live.</td>
          </tr>
        </tbody>
      </GuideTable>

      <h2>Already have a link? Make the QR code here</h2>
      <QrMaker />

      <h2>Way 1: a PDF on Google Drive</h2>
      <ol>
        <li>Save your menu as a PDF. One column with large letters is easiest on a phone.</li>
        <li>Upload it to Google Drive.</li>
        <li>
          Open <strong>Share</strong>, and under <strong>General access</strong> choose <strong>Anyone with the link</strong>. If you skip
          this, guests see a sign-in page.
        </li>
        <li>Copy the link and paste it in the box above.</li>
      </ol>
      <p>
        When prices change, don’t upload a second file, because that gets a new link and your printed codes still open the old one. In
        Drive, use <strong>Manage versions</strong> on the same file, which keeps its link.
      </p>

      <h2>Way 2: a live menu with My Menu</h2>
      <ol>
        <li>
          <Link href={ROUTES.signup}>Create a free account</Link> and enter your restaurant’s name and hours.
        </li>
        <li>Add categories and dishes with prices and a veg or non-veg mark. Photos are optional.</li>
        <li>Pick a theme, and switch on any of 10 Indian languages.</li>
        <li>We check each new restaurant by hand. Once yours is approved, publish the menu.</li>
        <li>Download the QR code, or print ready-made table cards, four to an A4 sheet.</li>
      </ol>
      <p>
        From then on you change a price on your phone and the next guest sees it. The printed code stays the same.{" "}
        <Link href={ROUTES.publicMenu(DEMO_MENU_SLUG)}>Open our sample menu</Link> to see what guests get.
      </p>

      <h2>How big to print the code</h2>
      <p>A common rule is to make the code at least a tenth as wide as the distance people scan it from.</p>
      <GuideTable label="QR code print sizes">
        <thead>
          <tr>
            <th scope="col">Where it goes</th>
            <th scope="col">Scanned from about</th>
            <th scope="col">Smallest width</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Table sticker or tent card</th>
            <td>30 cm</td>
            <td>3 cm</td>
          </tr>
          <tr>
            <th scope="row">Counter stand</th>
            <td>60 cm</td>
            <td>6 cm</td>
          </tr>
          <tr>
            <th scope="row">Poster on the wall or window</th>
            <td>2 m</td>
            <td>20 cm</td>
          </tr>
        </tbody>
      </GuideTable>
      <ul>
        <li>Print dark on light. Many phones struggle with a light code on a dark card.</li>
        <li>Leave the white border around the code. Scanners need it.</li>
        <li>Matt paper or matt lamination is easier to scan than gloss under bright lights.</li>
        <li>Write “Scan for menu” next to it, and the Wi-Fi password if your signal is weak.</li>
      </ul>

      <h2>Check before you print fifty</h2>
      <ol>
        <li>Print one and put it on a table.</li>
        <li>Scan it with an Android phone and an iPhone that are not signed in to your account.</li>
        <li>Try again in the evening, with the lights you use at dinner.</li>
        <li>Turn off Wi-Fi and see how long the menu takes on mobile data.</li>
      </ol>

      <h2>Keep a few printed menus</h2>
      <p>
        Some guests have a flat battery, no data, or simply prefer paper. A handful of printed menus covers them. With My Menu you can print
        your whole menu on paper from the same dishes.
      </p>

      <h2>Common questions</h2>
      <h3>Does a QR code expire?</h3>
      <p>
        A plain QR code holds only a link, so it works for as long as the link does. Some QR websites give you a code that goes through their
        own address, and it can stop when a trial ends. The code made on this page points straight to your link.
      </p>
      <h3>Do guests need an app?</h3>
      <p>No. The camera on most phones opens the link in the browser.</p>
      <h3>Can guests order from the QR menu?</h3>
      <p>
        With a PDF, no. My Menu has table ordering as a paid add-on, with a 14-day free trial. See <Link href={ROUTES.pricing}>prices</Link>.
      </p>
    </GuidePage>
  );
}
