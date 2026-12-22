import demoMenuJson from "@/data/demo-menu.json";
import type { DemoMenuJson } from "@/types";

const demoMenu = demoMenuJson as DemoMenuJson;

export interface HeroDish {
  id: string;
  name: string;
  description: string;
  price: number;
  veg: boolean;
  /** What people call it, for the search box. */
  words: string;
  /** Small square photo. */
  photo: string;
}

/** Dishes shown in the hero phone, taken from the real sample menu. */
const PICKS: Array<{ id: string; words: string }> = [
  { id: "c1", words: "coffee drink" },
  { id: "c3", words: "iced coffee drink" },
  { id: "s1", words: "bread toast starter" },
  { id: "s2", words: "cheese starter" },
  { id: "m4", words: "pizza cheese main" },
  { id: "m1", words: "fish main" },
  { id: "d1", words: "cake dessert sweet" },
  { id: "d2", words: "cake coffee dessert sweet" },
];

/** Runs on the server, so the whole sample menu isn't sent with the page. */
export function getHeroMenu() {
  const dishes: HeroDish[] = PICKS.flatMap(({ id, words }) => {
    const item = demoMenu.categories.flatMap((c) => c.items).find((i) => i.id === id);
    if (!item) return [];
    return [
      {
        id,
        photo: `/demo/thumbs/${id}.webp`,
        words,
        name: item.name,
        description: item.description ?? "",
        price: item.price,
        veg: !item.tags?.includes("non-veg"),
      },
    ];
  });
  return { name: demoMenu.restaurant, rating: demoMenu.rating ?? "", logoUrl: demoMenu.logoUrl ?? "", dishes };
}
