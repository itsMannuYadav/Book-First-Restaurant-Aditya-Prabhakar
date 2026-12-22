import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { createRestaurantWith } from "@/lib/supabase/restaurants";

vi.mock("@/lib/supabase/seed-menu", () => ({ seedStarterMenuWith: vi.fn() }));

type Row = Record<string, unknown>;

/** Just enough of the client: a restaurants table with unique ids and slugs. */
function fakeDb(rows: Row[]) {
  return {
    from: () => ({
      select: () => ({
        eq: (column: string, value: unknown) => {
          const found = { data: rows.filter((row) => row[column] === value), error: null };
          return { limit: async () => found, order: () => ({ limit: async () => found }) };
        },
      }),
      insert: (row: Row) => ({
        select: () => ({
          single: async () => {
            if (rows.some((other) => other.id === row.id || other.slug === row.slug)) {
              return { data: null, error: { code: "23505", message: "duplicate key" } };
            }
            rows.push(row);
            return { data: row, error: null };
          },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

const owner = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

it("gives an owner one restaurant when sign-in runs twice at once", async () => {
  const rows: Row[] = [];
  const db = fakeDb(rows);
  const both = await Promise.all([1, 1].map((n) => createRestaurantWith(db, { ownerId: owner(n), name: "Ravi Yadav" })));
  expect(rows).toHaveLength(1);
  expect(both[0].id).toBe(both[1].id);
});

it("still gives two owners with the same name their own restaurant", async () => {
  const rows: Row[] = [];
  const db = fakeDb(rows);
  await createRestaurantWith(db, { ownerId: owner(1), name: "Spice Garden" });
  await createRestaurantWith(db, { ownerId: owner(2), name: "Spice Garden" });
  expect(new Set(rows.map((row) => row.slug)).size).toBe(2);
});
