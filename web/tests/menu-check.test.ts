import { describe, expect, it } from "vitest";
import { pageShowsMenu } from "@/lib/menu/menu-check";
import { searchPattern } from "@/lib/supabase/bills";

describe("guest menu check", () => {
  it("needs a dish on the page, not only a page", () => {
    expect(pageShowsMenu("<p>Chef&#x27;s Biryani</p>", ["Chef's Biryani"])).toBe(true);
    expect(pageShowsMenu("<p>पनीर टिक्का</p>", ["Momo", "पनीर टिक्का"])).toBe(true);
    expect(pageShowsMenu("<title>Menu</title><p>Loading</p>", ["Tomato Soup"])).toBe(false);
    expect(pageShowsMenu("<p>No dishes yet</p>", [])).toBe(true);
  });
});

describe("bill search", () => {
  it("can't break out of the filter, and finds real names", () => {
    expect(searchPattern('a,status.eq.paid),(b"')).toBe("a status.eq.paid b");
    expect(searchPattern("  INV-2026/0012 ")).toBe("INV-2026/0012");
    expect(searchPattern("आशा %_*")).toBe("आशा");
    expect(searchPattern("+91 98765")).toBe("+91 98765");
  });
});
