import Link from "next/link";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { GstCalculator } from "@/features/guides/gst-calculator";
import { GuidePage, GuideTable } from "@/features/guides/guide-page";
import { pageMetadata } from "@/lib/seo/metadata";
import { toolGraph } from "@/lib/seo/structured-data";
import { cn } from "@/lib/utils";

const PATH = ROUTES.toolGst;
const TITLE = "Restaurant GST calculator and bill format";

export const metadata = pageMetadata(PATH);

export default function GstCalculatorPage() {
  return (
    <GuidePage
      path={PATH}
      crumb="GST calculator"
      title={TITLE}
      graph={[toolGraph(PATH, TITLE)]}
      intro={
        <p>
          Most restaurants, cafés and dhabas in India charge <strong>5% GST</strong> on food: 2.5% CGST and 2.5% SGST. On ₹500 of food that
          is ₹25, so the guest pays ₹525. Change the dishes below to work out your own bill, then print it as a sample.
        </p>
      }
    >
      <GstCalculator />

      <h2>Restaurant bill format in Excel and Word</h2>
      <p>
        Both files are for a 5% GST bill and need no sign-up. The Excel one does the sums: type the quantity and price, and it works out the
        discount, CGST, SGST, round-off and total.
      </p>
      <div className="flex flex-wrap gap-3">
        <a href="/downloads/restaurant-bill-format.xlsx" download className={cn(buttonVariants({ size: "lg" }), "!no-underline")}>
          Download for Excel
        </a>
        <a href="/downloads/restaurant-bill-format.docx" download className={cn(buttonVariants({ size: "lg", variant: "outline" }), "!no-underline")}>
          Download for Word
        </a>
      </div>
      <p>
        For a PDF, print the bill above and choose <strong>Save as PDF</strong>. In Excel, change the GST rate cell to 18% if your restaurant is
        at specified premises, or to 0% if you don’t charge GST.
      </p>

      <h2>Which GST rate applies to your restaurant</h2>
      <GuideTable label="GST rates for restaurants">
        <thead>
          <tr>
            <th scope="col">Your restaurant</th>
            <th scope="col">GST on the bill</th>
            <th scope="col">Credit for GST you paid</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Restaurant, café, dhaba, mess or canteen, for eating in or takeaway</th>
            <td>5% (2.5% + 2.5%)</td>
            <td>No, apart from a narrow exception since November 2026</td>
          </tr>
          <tr>
            <th scope="row">Restaurant at “specified premises”, meaning certain hotels</th>
            <td>18% (9% + 9%)</td>
            <td>Yes</td>
          </tr>
          <tr>
            <th scope="row">Registered under the composition scheme</th>
            <td>None. You pay 5% of turnover yourself</td>
            <td>No</td>
          </tr>
          <tr>
            <th scope="row">Not registered for GST</th>
            <td>None</td>
            <td>No</td>
          </tr>
        </tbody>
      </GuideTable>
      <p>
        <strong>Air conditioning makes no difference.</strong> The rate depends on where the restaurant is, not on whether it has AC.
      </p>
      <p>
        <strong>When is a hotel “specified premises”?</strong> When any room there was sold for more than ₹7,500 a day in the previous
        financial year, or when the hotel has declared itself one. A restaurant on its own street can’t choose 18%.
      </p>

      <h2>How to work it out by hand</h2>
      <h3>GST is added to your prices</h3>
      <p>Food total × 5 ÷ 100 = GST. For ₹840: 840 × 5 ÷ 100 = ₹42. The guest pays ₹882.</p>
      <h3>GST is already inside your prices</h3>
      <p>
        Price × 100 ÷ 105 = food value. For ₹840: 840 × 100 ÷ 105 = ₹800, so the GST inside is ₹40. Taking 5% off ₹840 gives ₹42, which is a
        common mistake.
      </p>
      <h3>With a discount</h3>
      <p>Take off a discount shown on the bill first, then work out GST on what is left.</p>

      <h2>What to put on a restaurant bill</h2>
      <ul>
        <li>Restaurant name, address and, if you have one, GSTIN</li>
        <li>
          Your 14-digit FSSAI licence or registration number. It has been <strong>compulsory on food bills since 1 January 2022</strong>
        </li>
        <li>A bill number that runs in order, and the date</li>
        <li>Each dish, its quantity and amount</li>
        <li>The discount, then the taxable value</li>
        <li>CGST and SGST on separate lines, with their rates</li>
        <li>The service code (SAC). Restaurant service falls under 9963</li>
        <li>Round-off, and the total</li>
      </ul>
      <p>
        On the composition scheme the slip is called a <strong>bill of supply</strong>. It shows no GST, and carries the words “Composition
        taxable person, not eligible to collect tax on supplies”. Pick it in the calculator to see one.
      </p>

      <h2>Service charge is not GST</h2>
      <p>
        GST goes to the government. A service charge is a tip for the staff, and the guest can say no to it. The consumer authority’s rules say a
        restaurant must not add it to the bill by default, and must not charge GST on it. The Delhi High Court upheld those rules on 28 March
        2025, and in July 2026 the authority acted against 41 restaurants.
      </p>

      <h2>Alcohol</h2>
      <p>Alcohol for drinking is outside GST. States tax it on their own, so keep it on separate lines or a separate bill.</p>

      <h2>Where this comes from</h2>
      <ul>
        <li>
          <a href="https://gstcouncil.gov.in/sites/default/files/2024-05/download_2024-05-17t162415.971.pdf">Notification 20/2019, Central Tax (Rate)</a>: 5%
          and 18% for restaurant service
        </li>
        <li>
          <a href="https://www.gstcouncil.gov.in/sites/default/files/2025-01/ctr05-2025.pdf">Notification 05/2025, Central Tax (Rate)</a>: what
          “specified premises” means since April 2025
        </li>
        <li>
          <a href="https://egazette.gov.in/WriteReadData/2026/277456.pdf">Gazette notification of October 2026</a>: the narrow input credit from
          another restaurant service
        </li>
        <li>
          <a href="https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/composition-levy-scheme.pdf">GST Council flyer</a> on the
          composition scheme
        </li>
        <li>
          <a href="https://fssai.gov.in/upload/advisories/2021/10/6156936ac80bbOrder_License_Number_Print_01_10_2021.pdf">FSSAI orders of 8 June and 30 September 2021</a>:
          the FSSAI number on bills
        </li>
        <li>
          <a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2286326&reg=48&lang=1">Government press release of 19 July 2026</a> on service
          charge
        </li>
      </ul>
      <p>
        We read these on 1 and 2 January 2027. This page explains the rules in general and is not tax advice, so check your own case with your
        accountant.
      </p>

      <h2>Bills that do this for you</h2>
      <p>
        My Menu’s GST billing add-on makes the bill from the table’s order, adds a UPI QR with the exact amount, and prints on 58 or 80 mm
        paper. It costs ₹199 a month after a 14-day free trial. <Link href={ROUTES.ownerDemo}>Try the sample dashboard</Link> or{" "}
        <Link href={ROUTES.pricing}>see all prices</Link>.
      </p>
    </GuidePage>
  );
}
