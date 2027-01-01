import Link from "next/link";
import { ROUTES } from "@/constants/routes";
import { GuidePage, GuideTable } from "@/features/guides/guide-page";
import { KotMaker } from "@/features/guides/kot-maker";
import { pageMetadata } from "@/lib/seo/metadata";
import { articleGraph } from "@/lib/seo/structured-data";

const PATH = ROUTES.guideKot;
const TITLE = "KOT in a restaurant: meaning, format and a free KOT maker";

export const metadata = pageMetadata(PATH, { article: true });

export default function KotGuide() {
  return (
    <GuidePage
      path={PATH}
      crumb="KOT"
      title={TITLE}
      graph={[articleGraph({ path: PATH, headline: TITLE, published: "2027-01-01" })]}
      intro={
        <p>
          <strong>KOT stands for kitchen order ticket.</strong> It is the slip that tells the kitchen what to cook and for which table. It shows
          dishes and quantities, not prices, and it is not a bill.
        </p>
      }
    >
      <h2>Make a KOT</h2>
      <p>Change the sample, then print it on a thermal printer or plain paper.</p>
      <KotMaker />

      <h2>What goes on a KOT</h2>
      <ul>
        <li>
          <strong>Table number</strong>, or “Takeaway”. Make it the biggest thing on the slip.
        </li>
        <li>
          <strong>KOT number</strong>, running in order, so a missing slip is noticed.
        </li>
        <li>
          <strong>Time</strong>, so the kitchen cooks the oldest order first.
        </li>
        <li>
          <strong>Quantity and dish</strong>, with the quantity first.
        </li>
        <li>
          <strong>Notes</strong> such as “no onion”, right under the dish they belong to.
        </li>
        <li>
          <strong>Waiter’s name</strong>, so the cook knows whom to ask.
        </li>
      </ul>

      <h2>KOT and bill: the difference</h2>
      <GuideTable label="KOT compared with a bill">
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">KOT</th>
            <th scope="col">Bill</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Who reads it</th>
            <td>The kitchen</td>
            <td>The guest</td>
          </tr>
          <tr>
            <th scope="row">When it is made</th>
            <td>Each time the table orders</td>
            <td>Once, at the end</td>
          </tr>
          <tr>
            <th scope="row">Prices and GST</th>
            <td>No</td>
            <td>Yes</td>
          </tr>
          <tr>
            <th scope="row">How many for one table</th>
            <td>One for each round of orders</td>
            <td>Usually one, covering every KOT</td>
          </tr>
        </tbody>
      </GuideTable>
      <p>
        For the bill, use our <Link href={ROUTES.toolGst}>restaurant GST calculator</Link>.
      </p>

      <h2>How a KOT moves through a restaurant</h2>
      <ol>
        <li>The waiter takes the order and writes or enters it.</li>
        <li>The kitchen gets one copy. In a busy place the tandoor, the main kitchen and the bar each get only their own dishes.</li>
        <li>The cook sticks it on the rail and works from oldest to newest.</li>
        <li>The dish goes out, and the slip is crossed off or spiked.</li>
        <li>At the end, the cashier makes the bill from that table’s KOTs.</li>
      </ol>
      <p>
        At closing time, match KOT numbers against bills. A KOT with no bill means food left the kitchen and nobody was charged, or the order was
        cancelled and nobody wrote it down.
      </p>

      <h2>Other tickets you may hear about</h2>
      <ul>
        <li>
          <strong>BOT</strong>: bar or beverage order ticket, the same idea for drinks.
        </li>
        <li>
          <strong>Running KOT</strong>: an extra order added to a table that is already eating.
        </li>
        <li>
          <strong>Void or cancelled KOT</strong>: a dish taken back. Write the reason and who allowed it.
        </li>
        <li>
          <strong>NC KOT</strong>: “no charge”, for staff meals or a dish on the house.
        </li>
      </ul>

      <h2>Paper book or printed KOT?</h2>
      <p>
        A duplicate book is fine for a few tables: one copy for the kitchen, one for the cashier. Printed tickets help when handwriting causes
        wrong dishes, or when the waiter’s walk to the kitchen slows things down.
      </p>
      <p>
        With My Menu’s table ordering add-on, an order from a waiter’s phone or a guest’s QR scan becomes a KOT that the kitchen can print or read
        on a screen. It costs ₹299 a month after a 14-day free trial. <Link href={ROUTES.ownerDemoOrders}>Try the sample orders screen</Link>, or{" "}
        <Link href={ROUTES.pricing}>see all prices</Link>.
      </p>
    </GuidePage>
  );
}
