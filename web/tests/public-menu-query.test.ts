import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { createDb } from "./db";

/** Every "table(...)" inside a select, as [file, what it asks for]. */
function embeds(): Array<[string, string]> {
  const src = new URL("../src/", import.meta.url);
  return readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .flatMap((file) =>
      [...readFileSync(new URL(file.replaceAll("\\", "/"), src), "utf8").matchAll(/\.select\(\s*["'`]([^"'`]*)["'`]/g)].flatMap(([, columns]) =>
        [...columns.matchAll(/([\w!]+)\(/g)].map(([, embed]): [string, string] => [file, embed]),
      ),
    );
}

it("names the key of every linked table, so a new table can't stop guest menus from opening", async () => {
  const found = embeds();
  expect(found.map(([, embed]) => embed)).toContain("menu_items!menu_items_restaurant_id_fkey");
  const { pg } = await createDb();
  const keys = (await pg.query<{ conname: string }>("select conname from pg_constraint where contype = 'f'")).rows.map((row) => row.conname);
  for (const [file, embed] of found) expect(keys, `${file}: ${embed}`).toContain(embed.split("!")[1]);
});
