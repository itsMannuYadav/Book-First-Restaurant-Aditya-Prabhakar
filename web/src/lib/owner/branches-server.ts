import { addOnPhase, placesAllowed } from "@/constants/plan";
import { reconcilePlan } from "@/lib/owner/entitlements-server";
import { OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { isSlugAvailableWith } from "@/lib/supabase/restaurants";
import { DbError, throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { slugify, uniqueSlug } from "@/lib/utils/string";

export type NewBranch = { from: string; name: string; address: string; menu: "shared" | "copy" | "empty" };

const SETUP_NEEDED = "Branches aren’t switched on yet. Run 20261230000000_branches.sql in Supabase first, then try again.";

const SHARE_SETUP_NEEDED = "Sharing a menu isn’t switched on yet. Run 20261231000000_shared_menu.sql in Supabase first, then try again.";

/** Opens a branch with the settings of an existing one. Returns its id. */
export async function addBranch(actor: OwnerActor, input: NewBranch): Promise<string> {
  const plan = await reconcilePlan(actor.uid);
  const db = getServiceClient();
  const owned = await db.from("restaurants").select("id", { count: "exact", head: true }).eq("owner_id", actor.uid);
  throwIfError(owned.error);
  if ((owned.count ?? 0) >= placesAllowed(plan.modules, plan.addOns)) {
    throw new OwnerAuthError(
      plan.addOns.branches?.trialEndsAt && addOnPhase(plan.addOns.branches) === "trial"
        ? "The free trial covers two restaurants. Pay for your plan to add more."
        : "Add another restaurant on the Plan page first.",
      403,
    );
  }
  const plain = slugify(input.name);
  const free = Boolean(plain) && (await isSlugAvailableWith(db, plain));
  const add = (slug: string) =>
    db.rpc("add_branch", {
      p_owner: actor.uid,
      p_from: input.from,
      p_name: input.name,
      p_slug: slug,
      p_address: input.address,
      p_copy_menu: input.menu !== "empty",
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
  if (input.menu === "shared") {
    // The branch exists by now with the menu copied; sharing can be set later too.
    const source = await db.from("restaurants").select("menu_from").eq("id", input.from).maybeSingle();
    const main = (source.data?.menu_from as string | null | undefined) ?? input.from;
    await shareMenu(actor, { from: main, to: branch.id, keepPrices: true, go: true }).catch((err) =>
      console.error("[branches] menu copied but not shared", err),
    );
  }
  return branch.id;
}

export type ShareResult = { same: number; added: number; own: number; prices: number };

/** Makes one branch follow another's menu, or with `go` false says what would change. */
export async function shareMenu(
  actor: OwnerActor,
  input: { from: string; to: string; keepPrices: boolean; go: boolean },
): Promise<ShareResult> {
  if (!actor.modules.branches) throw new OwnerAuthError("Add Second restaurant to your plan first.", 403);
  const { data, error } = await getServiceClient().rpc("share_menu", {
    p_owner: actor.uid,
    p_from: input.from,
    p_to: input.to,
    p_keep_prices: input.keepPrices,
    p_go: input.go,
  });
  if (error) throw shareError(error);
  return data as ShareResult;
}

/** Gives a branch its own menu again; it keeps what is on it now. */
export async function unshareMenu(actor: OwnerActor, id: string): Promise<void> {
  const { error } = await getServiceClient().rpc("unshare_menu", { p_owner: actor.uid, p_id: id });
  if (error) throw shareError(error);
}

function shareError(error: { code?: string; message: string }): Error {
  if (error.code === "PGRST202" || error.code === "42883") return new OwnerAuthError(SHARE_SETUP_NEEDED, 503);
  if (error.code === "P0002") return new OwnerAuthError(error.message, 404);
  if (error.code === "42501") return new OwnerAuthError(error.message, 409);
  return new DbError(error.message, error.code);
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
