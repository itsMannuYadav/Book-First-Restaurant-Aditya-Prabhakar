import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";
import { normalizeModules } from "@/constants/modules";
import { effectiveModules } from "@/constants/plan";
import { isStaffRole, type StaffRole } from "@/constants/staff";
import type { OwnerModules } from "@/types";

export interface StaffSession {
  uid: string;
  name: string;
  role: StaffRole;
  restaurantId: string;
  ownerId: string;
  active: boolean;
  modules: OwnerModules;
}

/** The signed-in staff member's own record (row level security lets them read it). */
export async function getStaffSession(uid: string): Promise<StaffSession | null> {
  const { data, error } = await requireSupabase()
    .from("staff")
    .select("id, name, role, restaurant_id, owner_id, active, modules")
    .eq("id", uid)
    .maybeSingle();
  throwIfError(error);
  if (!data || !isStaffRole(data.role)) return null;
  return {
    uid,
    name: String(data.name ?? ""),
    role: data.role,
    restaurantId: String(data.restaurant_id ?? ""),
    ownerId: String(data.owner_id ?? ""),
    active: data.active === true,
    modules: {
      // Older records don't name the newer extras: those follow what they need.
      ...effectiveModules(normalizeModules(data.modules as Partial<OwnerModules> | null), {}),
      branches: false,
      staff: false,
    },
  };
}

export type StaffRosterEntry = { id: string; name: string; role: StaffRole };

export async function fetchStaffRoster(code: string): Promise<{
  restaurantName: string;
  staff: StaffRosterEntry[];
}> {
  const res = await fetch(`/api/staff/roster?code=${encodeURIComponent(code.trim())}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || "Restaurant not found.");
  return json;
}

/** PIN check happens on the server, which returns a one-time sign-in token. */
export async function signInStaff(input: {
  code: string;
  staffId: string;
  pin: string;
}): Promise<void> {
  const res = await fetch("/api/staff/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.tokenHash) throw new Error(json.message || "Could not sign in.");
  const { error } = await requireSupabase().auth.verifyOtp({
    token_hash: json.tokenHash,
    type: "magiclink",
  });
  if (error) throw new Error("Could not sign in. Try again.");
}
