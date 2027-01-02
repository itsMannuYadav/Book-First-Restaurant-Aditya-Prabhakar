import { requireSupabase } from "@/lib/supabase/require";
import { mapUserRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import type { UserProfile } from "@/types";

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const { data, error } = await requireSupabase()
    .from("users")
    .select("*")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(error);
  return data ? mapUserRow(data) : null;
}
