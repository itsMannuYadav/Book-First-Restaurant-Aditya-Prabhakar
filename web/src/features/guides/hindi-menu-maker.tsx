"use client";

import { useState } from "react";
import { Copy, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { HindiSection } from "@/features/guides/hindi-dishes";

/** The green or red square Indian menus use. */
function FoodMark({ nonVeg }: { nonVeg: boolean }) {
  return (
    <span className={`grid size-3.5 shrink-0 place-items-center border ${nonVeg ? "border-red-700" : "border-green-700"}`}>
      <span className={`size-1.5 rounded-full [print-color-adjust:exact] ${nonVeg ? "bg-red-700" : "bg-green-700"}`} aria-hidden />
      <span className="sr-only">{nonVeg ? "नॉन-वेज" : "वेज"}</span>
    </span>
  );
}

/** A dish list to read, or to tick, price and print as a one-page menu. */
export function HindiMenuMaker({ sections }: { sections: HindiSection[] }) {
  const [name, setName] = useState("");
  const [english, setEnglish] = useState(true);
  /** Price typed for each ticked dish, by its English name. */
  const [picked, setPicked] = useState<Record<string, string>>({});

  const chosen = sections
    .map((section) => ({ ...section, dishes: section.dishes.filter((dish) => dish.en in picked) }))
    .filter((section) => section.dishes.length);
  const count = Object.keys(picked).length;

  function toggle(en: string) {
    setPicked((all) => {
      const next = { ...all };
      if (en in next) delete next[en];
      else next[en] = "";
      return next;
    });
  }

  async function copy() {
    const text = [
      name.trim(),
      ...chosen.map((section) =>
        [`*${section.hi}*`, ...section.dishes.map((dish) => `${dish.hi}${english ? ` (${dish.en})` : ""}${picked[dish.en] ? ` – ₹${picked[dish.en]}` : ""}`)].join("\n"),
      ),
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("मेन्यू कॉपी हो गया");
    } catch {
      toast.error("कॉपी नहीं हो पाया");
    }
  }

  return (
    <section aria-label="हिंदी मेन्यू लिस्ट" className="guide-tool print:block">
      <style>{`@media print { @page { size: A4; margin: 12mm; } .guide-body > :not(.guide-tool), .guide-tool-form { display: none !important; } }`}</style>

      <div className="guide-tool-form space-y-8">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <label className="block">
            <span className="text-sm font-semibold">रेस्टोरेंट का नाम</span>
            <Input value={name} maxLength={60} placeholder="मेन्यू के ऊपर छपेगा" onChange={(e) => setName(e.target.value)} className="mt-1.5" />
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={english} onChange={(e) => setEnglish(e.target.checked)} className="size-5 accent-[var(--primary)]" />
            <span>साथ में अंग्रेज़ी नाम भी छापें</span>
          </label>
        </div>

        {sections.map((section) => (
          <div key={section.id}>
            <h2 id={section.id}>
              {section.hi} <span lang="en" className="text-base font-normal text-muted-foreground">{section.en}</span>
            </h2>
            <ul className="mt-3 !list-none divide-y divide-border rounded-2xl border border-border bg-card !pl-0">
              {section.dishes.map((dish) => (
                <li key={dish.en} className="!mt-0 flex min-h-12 items-center gap-2 pr-2">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-4">
                    <input type="checkbox" checked={dish.en in picked} onChange={() => toggle(dish.en)} className="size-5 shrink-0 accent-[var(--primary)]" />
                    <FoodMark nonVeg={dish.nonVeg} />
                    <span className="min-w-0">
                      {dish.hi} <span lang="en" className="text-sm text-muted-foreground">{dish.en}</span>
                    </span>
                  </label>
                  {dish.en in picked ? (
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      placeholder="₹ दाम"
                      aria-label={`${dish.hi} का दाम`}
                      value={picked[dish.en]}
                      onChange={(e) => setPicked((all) => ({ ...all, [dish.en]: e.target.value }))}
                      className="w-24 shrink-0"
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="guide-tool-form sticky bottom-3 z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 shadow-lg">
        <p aria-live="polite" className="font-semibold">
          {count ? `${count} डिश चुनी` : "डिश पर टिक लगाएं"}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={!count} onClick={copy}>
            <Copy aria-hidden />
            कॉपी
          </Button>
          <Button type="button" disabled={!count} onClick={() => window.print()}>
            <Printer aria-hidden />
            छापें
          </Button>
        </div>
      </div>

      <div className="hidden bg-white text-black print:block" aria-hidden>
        <p className="mb-6 text-center text-3xl font-bold">{name.trim() || "मेन्यू"}</p>
        <div className="columns-2 gap-10">
          {chosen.map((section) => (
            <div key={section.id} className="mb-5">
              <p className="mb-1 break-after-avoid border-b border-black text-lg font-bold">{section.hi}</p>
              {section.dishes.map((dish) => (
                <div key={dish.en} className="flex break-inside-avoid items-baseline gap-2 py-0.5">
                  <FoodMark nonVeg={dish.nonVeg} />
                  <span className="min-w-0 flex-1">
                    {dish.hi}
                    {english ? <span className="block text-xs">{dish.en}</span> : null}
                  </span>
                  <span>{picked[dish.en] ? `₹${picked[dish.en]}` : "₹ ____"}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
