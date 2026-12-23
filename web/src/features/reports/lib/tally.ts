import { round2 } from "@/features/billing/lib/bill-calcs";
import { paymentsOf } from "@/features/billing/lib/payments";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { istDay } from "@/features/reports/lib/days";
import type { Bill } from "@/types";

/** What the accounts are called in the owner's Tally. */
export type Ledgers = Record<"cash" | "upi" | "card" | "other" | "credit" | "sales" | "cgst" | "sgst" | "round", string>;
export const LEDGERS: Ledgers = {
  cash: "Cash", upi: "UPI", card: "Card", other: "Other payments", credit: "Khata customers",
  sales: "Restaurant sales", cgst: "CGST", sgst: "SGST", round: "Round off",
};
const GROUP: Record<keyof Ledgers, string> = {
  cash: "Cash-in-Hand", upi: "Bank Accounts", card: "Bank Accounts", other: "Current Assets", credit: "Sundry Debtors",
  sales: "Sales Accounts", cgst: "Duties & Taxes", sgst: "Duties & Taxes", round: "Indirect Expenses",
};

const esc = (text: string) =>
  text
    // Tally refuses the whole file for one of these.
    .replace(/[\u0000-\u001f]/g, " ")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const wrap = (report: string, messages: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
<BODY><IMPORTDATA>
<REQUESTDESC><REPORTNAME>${report}</REPORTNAME></REQUESTDESC>
<REQUESTDATA>
${messages.map((x) => `<TALLYMESSAGE xmlns:UDF="TallyUDF">${x}</TALLYMESSAGE>`).join("\n")}
</REQUESTDATA>
</IMPORTDATA></BODY>
</ENVELOPE>
`;

/** The accounts the bills need, for the first time. */
export const tallyLedgers = (names: Ledgers) =>
  wrap(
    "All Masters",
    [...new Map((Object.keys(GROUP) as (keyof Ledgers)[]).map((key) => [names[key], key]))].map(
      ([name, key]) => `<LEDGER NAME="${esc(name)}" ACTION="Create"><NAME.LIST><NAME>${esc(name)}</NAME></NAME.LIST><PARENT>${esc(GROUP[key])}</PARENT></LEDGER>`,
    ),
  );

/** Money in is a debit: Tally writes debits as minus. */
type Entry = [ledger: string, amount: number];
function voucher(type: "Sales" | "Receipt", id: string, day: string, number: string, note: string, entries: Entry[]): string {
  const lines = entries.filter(([, amount]) => amount !== 0).map(([ledger, amount]) =>
    `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${esc(ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${amount < 0 ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${amount.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>`,
  );
  return [
    `<VOUCHER REMOTEID="${esc(id)}" VCHTYPE="${type}" ACTION="Create" OBJVIEW="Accounting Voucher View">`,
    `<DATE>${day.replaceAll("-", "")}</DATE><EFFECTIVEDATE>${day.replaceAll("-", "")}</EFFECTIVEDATE>`,
    `<VOUCHERTYPENAME>${type}</VOUCHERTYPENAME>${number ? `<VOUCHERNUMBER>${esc(number)}</VOUCHERNUMBER><REFERENCE>${esc(number)}</REFERENCE>` : ""}`,
    `<PARTYLEDGERNAME>${esc(entries[0][0])}</PARTYLEDGERNAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE>`,
    note ? `<NARRATION>${esc(note)}</NARRATION>` : "",
    ...lines,
    "</VOUCHER>",
  ].join("");
}

/**
 * One sales voucher per paid bill, on the day the bill was made, and a receipt
 * for each khata payment. Unpaid bills follow once they are paid, so each bill
 * is in exactly one download.
 */
export function tallyVouchers(bills: Bill[], paidBack: (CreditPaid & { id: string; name?: string })[], names: Ledgers): string {
  const sales = bills
    .filter((bill) => bill.status === "paid")
    .sort((a, b) => (a.finalizedAt || a.createdAt).localeCompare(b.finalizedAt || b.createdAt))
    .map((bill) => {
      const paid = paymentsOf(bill).map(({ mode, amount }): Entry => [names[mode], -amount]);
      const income: Entry[] = [
        [names.sales, round2(bill.subtotal - bill.discount.amount)],
        [names.cgst, bill.tax.cgstAmount],
        [names.sgst, bill.tax.sgstAmount],
      ];
      // Whatever is left is rounding, so the voucher always balances.
      const rest = round2(-[...paid, ...income].reduce((sum, [, amount]) => sum + amount, 0));
      const note = [bill.tableLabel, bill.customerName, bill.customerGstin && `GSTIN ${bill.customerGstin}`].filter(Boolean).join(", ");
      return voucher("Sales", bill.id, istDay(bill.finalizedAt || bill.createdAt), bill.billLabel, note, [...paid, ...income, [names.round, rest]]);
    });
  const receipts = paidBack.map((p) => voucher("Receipt", p.id, istDay(p.at), "", "Khata payment", [[names[p.mode], -p.amount], [names.credit, p.amount]]));
  return wrap("Vouchers", [...sales, ...receipts]);
}

export function saveXml(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/xml;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.xml`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
