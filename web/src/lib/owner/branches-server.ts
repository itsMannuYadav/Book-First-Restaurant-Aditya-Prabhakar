import { OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { isSlugAvailableWith } from "@/lib/supabase/restaurants";
import { DbError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { slugify, uniqueSlug } from "@/lib/utils/string";

export type NewBranch = { from: string; name: string; address: string; copyMenu: boolean };

const SETUP_NEEDED = "Branches aren’t switched on yet. Run 20261230000000_branches.sql in Supabase first, then try again.";

/** Opens a branch with the settings of an existing one. Returns its id. */
export async function addBranch(actor: OwnerActor, input: NewBranch): Promise<string> {
  const db = getServiceClient();
  const plain = slugify(input.name);
  const free = Boolean(plain) && (await isSlugAvailableWith(db, plain));
  const add = (slug: string) =>
    db.rpc("add_branch", {
      p_owner: actor.uid,
      p_from: input.from,
      p_name: input.name,
      p_slug: slug,
      p_address: input.address,
      p_copy_menu: input.copyMenu,
    });
  const spare = () => uniqueSlug(input.name, crypto.randomUUID());
  let { data, error } = await add(free ? plain : spare());
  // Someone took the link in between.
  if (error?.code === "23505") ({ data, error } = await add(spare()));
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") throw new OwnerAuthError(SETUP_NEEDED, 503);
    if (error.code === "P0002") throw new OwnerAuthError(error.message, 404);
    if (error.code === "42501") throw new OwnerAuthError(error.message, 403);
    throw new DbError(error.message, error.code);
  }
  const branch = data as { id: string; logo_url: string };
  await copyLogo(input.from, branch);
  return branch.id;
}

/** Its own file, so removing the logo at one branch leaves the other's alone. */
async function copyLogo(from: string, branch: { id: string; logo_url: string }) {
  const file = branch.logo_url.split(`/restaurants/${from}/`)[1]?.split("?")[0];
  if (!file) return;
  const db = getServiceClient();
  const path = `restaurants/${branch.id}/${file}`;
  const copied = await db.storage.from(STORAGE_BUCKET).copy(`restaurants/${from}/${file}`, path);
  if (copied.error) {
    console.error("[branches] logo not copied", copied.error.message);
    return;
  }
  const url = `${db.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl}?v=${Date.now().toString(36)}`;
  await db.from("restaurants").update({ logo_url: url }).eq("id", branch.id);
}
