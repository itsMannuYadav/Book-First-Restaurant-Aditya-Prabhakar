import demoMenuJson from "@/data/demo-menu.json";
import type { DemoMenuJson } from "@/types";

const demoMenu = demoMenuJson as DemoMenuJson;

export interface HeroDish {
  id: string;
  name: string;
  description: string;
  price: number;
  veg: boolean;
  emoji: string;
}

/** Dishes shown in the hero phone, taken from the real sample menu. */
const PICKS: Array<{ id: string; emoji: string }> = [
  { id: "c1", emoji: "☕" },
  { id: "c3", emoji: "🧋" },
  { id: "s1", emoji: "🍞" },
  { id: "s2", emoji: "🥗" },
  { id: "m4", emoji: "🍕" },
  { id: "m1", emoji: "🐟" },
  { id: "d1", emoji: "🍫" },
  { id: "d2", emoji: "🍰" },
];

/** Runs on the server, so the whole sample menu isn't sent with the page. */
export function getHeroMenu() {
  const dishes: HeroDish[] = PICKS.flatMap(({ id, emoji }) => {
    const item = demoMenu.categories.flatMap((c) => c.items).find((i) => i.id === id);
    if (!item) return [];
    return [
      {
        id,
        emoji,
        name: item.name,
        description: item.description ?? "",
        price: item.price,
        veg: !item.tags?.includes("non-veg"),
      },
    ];
  });
  return { name: demoMenu.restaurant, rating: demoMenu.rating ?? "", dishes };
}
