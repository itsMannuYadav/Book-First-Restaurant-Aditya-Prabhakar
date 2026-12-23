"use client";

import { useState } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useDemo } from "@/features/demo/demo-provider";
import { toNumber } from "@/features/stock/components/fields";
import type { MenuItemRecord } from "@/types";

/** The two things owners change every day. The rest needs an account. */
export default function DemoMenuPage() {
  const { categories, items, restaurant, changeDish } = useDemo();
  const [query, setQuery] = useState("");
  const text = query.trim().toLowerCase();
  const found = items.filter((item) => item.name.toLowerCase().includes(text));
  return (
    <div className="space-y-6">
      <PageHeader title="Menu Items" description="Change a price or mark a dish sold out, then see it under Tables. With an account you also get photos, videos, sizes and add-ons." />
      <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes" aria-label="Search dishes" className="max-w-md" />
      {categories.map((category) => {
        const dishes = found.filter((item) => item.categoryId === category.id);
        if (!dishes.length) return null;
        return (
          <section key={category.id} aria-label={category.name}>
            <h2 className="mb-2 font-heading text-lg font-semibold">{category.name}</h2>
            <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
              {dishes.map((item) => (
                <Dish key={item.id} item={item} currency={restaurant.currency} onChange={(change) => changeDish(item.id, change)} />
              ))}
            </ul>
          </section>
        );
      })}
      {found.length ? null : <p className="py-10 text-center text-sm text-muted-foreground">No dish with that name.</p>}
    </div>
  );
}

function Dish({ item, currency, onChange }: { item: MenuItemRecord; currency: string; onChange: (change: Partial<MenuItemRecord>) => void }) {
  const [price, setPrice] = useState(String(item.price));
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <span className="min-w-40 flex-1 font-medium">{item.name}</span>
      {item.variants.length ? (
        <span className="text-sm text-muted-foreground">
          {item.variants.map((v) => `${v.name} ${currency}${v.price}`).join(" · ")}
        </span>
      ) : (
        <span className="flex items-center gap-1.5">
          <span aria-hidden>{currency}</span>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            className="w-24"
            aria-label={`Price of ${item.name}`}
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              const value = toNumber(e.target.value);
              if (value !== null) onChange({ price: value });
            }}
          />
        </span>
      )}
      <span className="flex w-32 items-center justify-end gap-2 text-sm text-muted-foreground">
        {item.isAvailable ? "On sale" : "Sold out"}
        <Switch checked={item.isAvailable} aria-label={`${item.name} on sale`} onCheckedChange={(isAvailable) => onChange({ isAvailable })} />
      </span>
    </li>
  );
}
