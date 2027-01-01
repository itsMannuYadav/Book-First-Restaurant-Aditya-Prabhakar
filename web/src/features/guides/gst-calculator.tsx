"use client";

import { useState } from "react";
import { Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SlipPaper } from "@/features/guides/slip-paper";
import { gstBill, type GstChoice } from "@/features/guides/gst-bill";

type Row = { id: number; name: string; quantity: string; price: string };

const START: Row[] = [
  { id: 1, name: "Paneer butter masala", quantity: "1", price: "260" },
  { id: 2, name: "Butter naan", quantity: "4", price: "45" },
  { id: 3, name: "Masala chai", quantity: "2", price: "30" },
];

const CHOICES: Array<{ id: GstChoice; label: string }> = [
  { id: "5", label: "5%: most restaurants" },
  { id: "18", label: "18%: some hotels" },
  { id: "composition", label: "Composition scheme" },
  { id: "none", label: "Not registered for GST" },
];

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function GstCalculator() {
  const [rows, setRows] = useState(START);
  const [nextId, setNextId] = useState(4);
  const [choice, setChoice] = useState<GstChoice>("5");
  const [included, setIncluded] = useState(false);
  const [discount, setDiscount] = useState("");
  const [name, setName] = useState("");
  const [gstin, setGstin] = useState("");

  const change = (id: number, part: Partial<Row>) => setRows((all) => all.map((row) => (row.id === id ? { ...row, ...part } : row)));
  const taxed = choice === "5" || choice === "18";
  const { lines, totals } = gstBill({ rows, choice, included: taxed && included, discountPercent: discount });

  return (
    <section aria-label="GST calculator" className="guide-tool grid gap-5 rounded-2xl border border-border bg-card p-4 sm:p-5 print:block print:border-0 print:p-0">
      <div className="guide-tool-form space-y-5">
        <label className="block">
          <span className="text-sm font-semibold">GST on this bill</span>
          <select
            value={choice}
            onChange={(e) => setChoice(e.target.value as GstChoice)}
            className="mt-1.5 h-11 w-full rounded-xl border border-field-border bg-field px-3 text-base font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/20"
          >
            {CHOICES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className="text-sm font-semibold">Dishes: quantity, then price in ₹</legend>
          <div className="mt-1.5 space-y-3">
            {rows.map((row, i) => (
              <div key={row.id} className="grid grid-cols-[4rem_1fr_2.75rem] gap-2 sm:grid-cols-[1fr_4.5rem_7rem_2.75rem]">
                <Input aria-label={`Dish ${i + 1} name`} placeholder="Dish" value={row.name} maxLength={60} onChange={(e) => change(row.id, { name: e.target.value })} className="col-span-3 sm:col-span-1" />
                <Input aria-label={`Dish ${i + 1} quantity`} type="number" inputMode="numeric" min={0} value={row.quantity} onChange={(e) => change(row.id, { quantity: e.target.value })} />
                <Input aria-label={`Dish ${i + 1} price in rupees`} type="number" inputMode="decimal" min={0} placeholder="Price ₹" value={row.price} onChange={(e) => change(row.id, { price: e.target.value })} />
                <Button type="button" variant="ghost" className="size-11 p-0" aria-label={`Remove dish ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            className="mt-3"
            onClick={() => {
              setRows((all) => [...all, { id: nextId, name: "", quantity: "1", price: "" }]);
              setNextId(nextId + 1);
            }}
          >
            <Plus aria-hidden />
            Add a dish
          </Button>
        </fieldset>

        {taxed ? (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={included} onChange={(e) => setIncluded(e.target.checked)} className="size-5 accent-[var(--primary)]" />
            <span>My menu prices already include GST</span>
          </label>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm font-semibold">Discount %</span>
            <Input type="number" inputMode="decimal" min={0} max={100} placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="mt-1.5" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Restaurant name</span>
            <Input value={name} maxLength={60} placeholder="For the slip" onChange={(e) => setName(e.target.value)} className="mt-1.5" />
          </label>
          {choice === "none" ? null : (
            <label className="block">
              <span className="text-sm font-semibold">GSTIN</span>
              <Input value={gstin} maxLength={15} placeholder="15 characters" onChange={(e) => setGstin(e.target.value.toUpperCase())} className="mt-1.5" />
            </label>
          )}
        </div>
      </div>

      <div>
        <p aria-live="polite" className="guide-tool-form mb-3 font-heading text-2xl font-semibold">
          Guest pays {rupees(totals.total)}
        </p>
        <SlipPaper>
          <p className="text-center text-base font-bold break-words">{name || "Your restaurant"}</p>
          {choice !== "none" ? <p className="text-center">GSTIN: {gstin || "_______________"}</p> : null}
          <p className="mt-1 border-y border-dashed border-black py-1 text-center font-bold">
            {taxed ? "TAX INVOICE" : choice === "composition" ? "BILL OF SUPPLY" : "BILL"}
          </p>
          {choice === "composition" ? <p className="mt-1 text-center text-[11px]">Composition taxable person, not eligible to collect tax on supplies</p> : null}
          <p className="mt-1 flex justify-between gap-2">
            <span>Bill no. ____</span>
            <span>Date ________</span>
          </p>
          <table className="mt-1 w-full border-y border-dashed border-black">
            <thead>
              <tr className="text-left">
                <th className="py-1 font-bold">Item</th>
                <th className="py-1 text-right font-bold">Qty</th>
                <th className="py-1 pl-3 text-right font-bold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-0.5 pr-2 break-words">{line.name}</td>
                  <td className="py-0.5 text-right align-top">{line.quantity}</td>
                  <td className="py-0.5 pl-3 text-right align-top">{line.amount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-1">
            <Line label={taxed && included ? "Food value, before GST" : "Subtotal"} value={totals.subtotal} />
            {totals.discount.amount ? <Line label="Discount" value={-totals.discount.amount} /> : null}
            {taxed ? (
              <>
                <Line label={`CGST ${totals.tax.rate / 2}%`} value={totals.tax.cgstAmount} />
                <Line label={`SGST ${totals.tax.rate / 2}%`} value={totals.tax.sgstAmount} />
              </>
            ) : null}
            {totals.roundOff ? <Line label="Round-off" value={totals.roundOff} /> : null}
            <div className="mt-1 flex justify-between border-t border-dashed border-black pt-1 text-base font-bold">
              <dt>TOTAL</dt>
              <dd>{rupees(totals.total)}</dd>
            </div>
          </dl>
          {taxed ? <p className="mt-2 text-center text-[11px]">SAC 9963. Sample made at mymenu.myparaverse.company</p> : null}
        </SlipPaper>
        <Button type="button" className="guide-tool-form mt-4" onClick={() => window.print()}>
          <Printer aria-hidden />
          Print or save as PDF
        </Button>
      </div>
    </section>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd>{value.toFixed(2)}</dd>
    </div>
  );
}
