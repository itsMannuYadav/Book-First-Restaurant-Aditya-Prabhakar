import { expect, it, vi } from "vitest";
import { getPublicMenuMeta } from "@/lib/supabase/public-menu-meta";

let row: object;
vi.mock("@/lib/supabase/server", () => {
  const query = { select: () => query, eq: () => query, limit: () => query, maybeSingle: async () => ({ data: row }) };
  return { isServerConfigured: () => true, getServiceClient: () => ({ from: () => query }) };
});

it("names a restaurant in link previews only once it is live", async () => {
  row = { name: "Spice", address: "4 MG Road", status: "draft", menu_public_enabled: true };
  expect(await getPublicMenuMeta("spice")).toBeNull();
  row = { ...row, status: "published" };
  expect(await getPublicMenuMeta("spice")).toMatchObject({ name: "Spice", address: "4 MG Road" });
});
