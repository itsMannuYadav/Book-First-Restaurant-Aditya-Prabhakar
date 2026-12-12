import { requireSupabase } from "@/lib/supabase/require";
import { mapUserRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import type { AccountStatus, UserProfile } from "@/types";

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const { data, error } = await requireSupabase()
    .from("users")
    .select("*")
    .eq("uid", uid)
    .maybeSingle();
  throwIfError(error);
  return data ? mapUserRow(data) : null;
}

export function canPublishRestaurant(input: {
  accountStatus: AccountStatus;
  approvalStatus: string;
}): boolean {
  return (
    input.accountStatus === "active" && input.approvalStatus === "approved"
  );
}
