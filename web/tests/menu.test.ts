import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FESTIVALS_KNOWN_UNTIL,
  OCCASIONS,
  istDate,
  occasionGreeting,
  occasionOn,
  occasionWindows,
  seasonOn,
  upcomingOccasions,
} from "@/lib/menu/occasions";
import { CATALOG_DISHES } from "@/data/dish-catalog";
import { catalogPhoto, matchDishPhoto, searchDishPhotos, shownPhoto } from "@/lib/menu/dish-photos";
import { DEFAULT_PLATFORM, parsePlatformSettings } from "@/lib/platform/settings";
import { safeImageUrl } from "@/lib/menu/image-url";
import { categoryForSection, rowReady, rowToItem, toScanRows, type ScanResult } from "@/lib/menu/scan";
import { clientIp } from "@/lib/utils/client-ip";
import type { Category } from "@/types";

describe("festival looks", () => {
  it.each([
    ["2026-12-21", null],
    ["2026-12-22", "christmas"],
    ["2026-12-26", "christmas"],
    ["2026-12-27", null],
    ["2026-12-29", "newyear"],
    ["2027-01-02", "newyear"],
    ["2027-03-22", "holi"],
    ["2027-10-05", "navratri"],
    ["2027-10-09", "dussehra"],
    ["2027-10-29", "diwali"],
    ["2027-11-05", null],
  ])("%s → %s", (date, expected) => expect(occasionOn(date)).toBe(expected));

  it("respects the owner's choices", () => {
    expect(occasionOn("2026-12-25", { autoThemes: "off" })).toBeNull();
    expect(occasionOn("2026-12-25", { mutedOccasions: ["christmas"] })).toBeNull();
    expect(seasonOn("2026-12-10", { autoThemes: "festivals" })).toBeNull();
    expect(seasonOn("2026-12-10")).toBe("winter");
  });
  it("shows Onam in Kerala only, and greets in local words", () => {
    expect(occasionOn("2028-09-01")).not.toBe("onam");
    expect(occasionOn("2028-09-01", { address: "MG Road, Kochi" })).toBe("onam");
    expect(occasionGreeting("harvest", "en", "T Nagar, Chennai")).toBe("Happy Pongal");
  });
  it("uses the date in India", () => expect(istDate(Date.parse("2026-12-24T19:00:00Z"))).toBe("2026-12-25"));
  it("gives every festival its days each year", () => {
    for (const year of [2027, 2028, 2029, 2030]) {
      expect(new Set(occasionWindows(year).map((w) => w.id)).size).toBe(Object.keys(OCCASIONS).length);
    }
  });
  it("lists what's coming in order", () => {
    expect(upcomingOccasions("2026-12-22", "", 3).map((w) => w.id)).toEqual(["christmas", "newyear", "harvest"]);
  });
  it("knows festival dates for at least another year (add more in occasions.ts)", () => {
    expect(Date.parse(FESTIVALS_KNOWN_UNTIL) - Date.now()).toBeGreaterThan(365 * 86_400_000);
  });
});

describe("what the team controls", () => {
  const set = (value: object) => parsePlatformSettings(value);

  it("falls back to everything on when settings are missing or broken", () => {
    for (const raw of [undefined, null, "x", [], { hiddenPhotos: 3, photos: [1], mutedOccasions: {}, occasionDays: "x" }]) {
      expect(parsePlatformSettings(raw)).toEqual(DEFAULT_PLATFORM);
    }
  });
  it("turns looks off for every menu, all or one festival", () => {
    expect(occasionOn("2026-12-25", { platform: set({ looksOn: false }) })).toBeNull();
    expect(seasonOn("2026-12-10", { platform: set({ looksOn: false }) })).toBeNull();
    expect(occasionOn("2026-12-25", { platform: set({ mutedOccasions: ["christmas"] }) })).toBeNull();
    expect(upcomingOccasions("2026-12-22", "", 1, set({ mutedOccasions: ["christmas"] }))[0].id).toBe("newyear");
  });
  it("follows a corrected date and ignores an impossible one", () => {
    const moved = { platform: set({ occasionDays: { "bakrid-2027": "2027-05-20" } }) };
    expect(occasionOn("2027-05-15", moved)).toBeNull();
    expect(occasionOn("2027-05-21", moved)).toBe("bakrid");
    expect(set({ occasionDays: { "eid-2027": "2028-03-11", "eid-2028": "2028-02-31", "x-2027": "2027-01-01" } }).occasionDays).toEqual({});
    // Navratri runs until the day before Dussehra, wherever that is moved to.
    expect(occasionOn("2027-10-09", { platform: set({ occasionDays: { "dussehra-2027": "2027-10-10" } }) })).toBe("navratri");
  });
  it("takes a hidden photo off everywhere", () => {
    const library = set({ hiddenPhotos: ["masala-dosa"] });
    expect(matchDishPhoto("Masala Dosa", [], library)).toBeNull();
    expect(matchDishPhoto("Masala Dosa")).not.toBeNull();
    expect(searchDishPhotos("masala dosa", { library }).some((p) => p.dish.id === "masala-dosa")).toBe(false);
    expect(shownPhoto("/dishes/masala-dosa.webp", library)).toBeUndefined();
    expect(shownPhoto("https://x.supabase.co/mine.jpg", library)).toBe("https://x.supabase.co/mine.jpg");
  });
  it("shows the team's own photo, and offers it for a dish we had none for", () => {
    const url = "https://x.supabase.co/storage/v1/object/public/restaurant-assets/library/veg-frankie-1.jpg";
    const library = set({ photos: { "veg-frankie": url, "masala-dosa": "javascript:alert(1)" } });
    expect(matchDishPhoto("Veg Frankie", [], library)?.url).toBe("/dishes/veg-frankie.webp");
    expect(shownPhoto("/dishes/veg-frankie.webp", library)).toBe(url);
    expect(shownPhoto("/dishes/veg-frankie.webp", DEFAULT_PLATFORM)).toBeUndefined();
    expect(shownPhoto("/dishes/masala-dosa.webp", library)).toBe("/dishes/masala-dosa.webp");
  });
});

describe("dish photos", () => {
  const files = CATALOG_DISHES.filter((d) => catalogPhoto(d.id));
  it("all exist on disk", () => {
    for (const dish of files) expect(existsSync(`public${catalogPhoto(dish.id)}`), dish.id).toBe(true);
  });
  it("never puts a meat photo on a veg dish", () => {
    for (const [name, tags] of [
      ["Veg Biryani", ["veg"]], ["Paneer Tikka Masala", ["veg"]], ["Gobi Manchurian", ["veg"]],
      ["Soya Chaap Tikka", ["veg"]], ["Mushroom 65", ["veg"]], ["Veg Butter Chicken", ["veg"]],
    ] as const) {
      const photo = matchDishPhoto(name, [...tags]);
      if (photo) expect(photo.dish.tags, `${name} → ${photo.dish.name}`).toContain("veg");
    }
  });
  it("only accepts our photos and https links", () => {
    expect(safeImageUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeImageUrl("http://x.com/a.jpg")).toBeUndefined();
    expect(safeImageUrl("/dishes/../../etc")).toBeUndefined();
    expect(safeImageUrl("/dishes/samosa.webp")).toBe("/dishes/samosa.webp");
  });
});

describe("menu scan", () => {
  const dish = { description: "", price: null, portions: [], diet: "unknown" as const, unsure: false };
  const page: ScanResult = {
    isMenu: true,
    sections: [
      { name: "Main Course", dishes: [
        { ...dish, name: "Dal Makhani", portions: [{ name: "Half", price: 140 }, { name: "Full", price: 240 }] },
        { ...dish, name: "  Chef's   Surprise ", price: 0 },
        { ...dish, name: "Dal Makhani", price: 240 },
        { ...dish, name: "Samosa", price: 30 },
      ] },
    ],
  };
  const rows = toScanRows([page], ["samosa"]);
  it("keeps portions, drops repeats and unticks dishes already on the menu", () => {
    expect(rows.map((r) => [r.name, r.prices, r.selected])).toEqual([
      ["Dal Makhani", ["140", "240"], true],
      ["Chef's Surprise", [""], true],
      ["Samosa", ["30"], false],
    ]);
  });
  it("never invents a price", () => {
    expect(rowReady(rows[1])).toBe(false);
    expect(rowToItem(rows[0], "c1")).toMatchObject({ price: 140, categoryId: "c1", variants: [{ name: "Half", price: 140 }, { name: "Full", price: 240 }] });
  });
  it("keeps veg and non-veg sections apart", () => {
    const categories = [{ id: "s", name: "Starters" }] as Category[];
    expect(categoryForSection("STARTERS", categories)?.id).toBe("s");
    expect(categoryForSection("Non Veg Starters", categories)).toBeNull();
  });
});

describe("caller address", () => {
  const ip = (headers: Record<string, string>) => clientIp(new Request("https://x", { headers }));
  it("trusts Vercel's header first and treats an IPv6 /64 as one caller", () => {
    expect(ip({ "x-forwarded-for": "6.6.6.6", "x-vercel-forwarded-for": "1.2.3.4" })).toBe("1.2.3.4");
    expect(ip({ "x-forwarded-for": "2001:db8:0:1::5" })).toBe(ip({ "x-forwarded-for": "2001:0db8:0000:0001:aaaa::9" }));
  });
});
