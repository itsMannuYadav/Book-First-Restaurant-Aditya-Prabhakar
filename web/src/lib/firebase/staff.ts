import { doc, getDoc } from "firebase/firestore";
import { signInWithCustomToken } from "firebase/auth";
import { requireFirebase } from "@/lib/firebase/require";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { normalizeModules } from "@/constants/modules";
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

/** The signed-in staff member's own record (rules let them read it). */
export async function getStaffSession(uid: string): Promise<StaffSession | null> {
  const { db } = requireFirebase();
  const snap = await getDoc(doc(db, COLLECTIONS.staff, uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (!isStaffRole(data.role)) return null;
  return {
    uid,
    name: String(data.name ?? ""),
    role: data.role,
    restaurantId: String(data.restaurantId ?? ""),
    ownerId: String(data.ownerId ?? ""),
    active: data.active === true,
    modules: {
      ...normalizeModules(data.modules as Partial<OwnerModules>),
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
  if (!res.ok || !json.token) throw new Error(json.message || "Could not sign in.");
  const { auth } = requireFirebase();
  await signInWithCustomToken(auth, json.token);
}
