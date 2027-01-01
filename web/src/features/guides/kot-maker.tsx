"use client";

import { useState } from "react";
import { Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SlipPaper } from "@/features/guides/slip-paper";

type Row = { id: number; name: string; quantity: string; note: string };

const START: Row[] = [
  { id: 1, name: "Paneer tikka", quantity: "1", note: "Less spicy" },
  { id: 2, name: "Dal makhani", quantity: "1", note: "" },
  { id: 3, name: "Butter naan", quantity: "4", note: "2 now, 2 later" },
];

export function KotMaker() {
  const [rows, setRows] = useState(START);
  const [nextId, setNextId] = useState(4);
  const [head, setHead] = useState({ table: "5", number: "27", waiter: "Ravi", time: "8:15 pm" });
  const change = (id: number, part: Partial<Row>) => setRows((all) => all.map((row) => (row.id === id ? { ...row, ...part } : row)));
  const shown = rows.filter((row) => row.name.trim());

  return (
    <section aria-label="KOT maker" className="guide-tool grid gap-5 rounded-2xl border border-border bg-card p-4 sm:p-5 print:block print:border-0 print:p-0">
      <div className="guide-tool-form space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["table", "Table"],
              ["number", "KOT no."],
              ["waiter", "Waiter"],
              ["time", "Time"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block">
              <span className="text-sm font-semibold">{label}</span>
              <Input value={head[key]} maxLength={20} onChange={(e) => setHead({ ...head, [key]: e.target.value })} className="mt-1.5" />
            </label>
          ))}
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Quantity, dish, and a note for the cook</legend>
          <div className="mt-1.5 space-y-3">
            {rows.map((row, i) => (
              <div key={row.id} className="grid grid-cols-[4rem_1fr_2.75rem] gap-2 sm:grid-cols-[4.5rem_1fr_1fr_2.75rem]">
                <Input aria-label={`Dish ${i + 1} quantity`} type="number" inputMode="numeric" min={1} value={row.quantity} onChange={(e) => change(row.id, { quantity: e.target.value })} />
                <Input aria-label={`Dish ${i + 1} name`} placeholder="Dish" value={row.name} maxLength={60} onChange={(e) => change(row.id, { name: e.target.value })} className="col-span-2 sm:col-span-1" />
                <Input aria-label={`Dish ${i + 1} note for the cook`} placeholder="Note for the cook" value={row.note} maxLength={80} onChange={(e) => change(row.id, { note: e.target.value })} className="col-span-2 sm:col-span-1" />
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
              setRows((all) => [...all, { id: nextId, name: "", quantity: "1", note: "" }]);
              setNextId(nextId + 1);
            }}
          >
            <Plus aria-hidden />
            Add a dish
          </Button>
        </fieldset>
      </div>
      <div>
        <SlipPaper>
          <p className="border-b border-dashed border-black pb-2 text-center text-[11px] tracking-widest uppercase">Kitchen order ticket</p>
          <div className="flex items-end justify-between border-b border-dashed border-black py-2">
            <div>
              <p className="text-[11px] uppercase">Table</p>
              <p className="text-2xl leading-none font-bold break-words">{head.table || "—"}</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold">#{head.number || "—"}</p>
              <p className="text-[11px]">{[head.time, head.waiter].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <ul className="list-none divide-y divide-dashed divide-black/40 !pl-0">
            {shown.map((row) => (
              <li key={row.id} className="!mt-0 flex gap-2 py-1.5">
                <span className="w-9 shrink-0 text-lg font-bold">{Number(row.quantity) || 1}×</span>
                <span className="min-w-0 break-words">
                  <span className="font-bold">{row.name}</span>
                  {row.note ? <span className="block text-[12px]">{row.note}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </SlipPaper>
        <Button type="button" className="guide-tool-form mt-4" onClick={() => window.print()}>
          <Printer aria-hidden />
          Print this KOT
        </Button>
      </div>
    </section>
  );
}
