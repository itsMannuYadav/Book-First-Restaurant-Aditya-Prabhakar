import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getServiceClient } from "@/lib/supabase/server";
import { throwIfError } from "@/lib/supabase/rows";
import { nowIso, slugify } from "@/lib/utils/string";
import {
  MAX_STAFF,
  STAFF_LOCK_MINUTES,
  STAFF_MAX_PIN_ATTEMPTS,
  STAFF_PIN_PATTERN,
  isStaffRole,
  staffModules,
  type StaffRole,
} from "@/constants/staff";
import { OwnerAuthError, loadAccount } from "@/lib/owner/auth";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

/**
 * Staff members are real Supabase auth users with a made-up address on a
 * reserved domain and `app_metadata.staff = true`. They never type that
 * address or a password: the server checks their PIN and hands back a
 * one-time sign-in token.
 * (The domain keeps the old product name: existing staff accounts use it.)
 */
const STAFF_EMAIL_DOMAIN = "staff.dinefirst.invalid";

export type StaffMember = {
  id: string;
  name: string;
  role: StaffRole;
  active: boolean;
  lastLoginAt?: string;
  createdAt: string;
};

async function hashPin(pin: string, salt = randomBytes(16)) {
  const hash = await scrypt(pin, salt, 32);
  return { pin_hash: hash.toString("hex"), pin_salt: salt.toString("hex") };
}

async function pinMatches(pin: string, pinHash: string, pinSalt: string) {
  const expected = Buffer.from(pinHash, "hex");
  const actual = await scrypt(pin, Buffer.from(pinSalt, "hex"), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function assertPin(pin: string) {
  if (!STAFF_PIN_PATTERN.test(pin)) {
    throw new OwnerAuthError("PIN must be 4 to 6 digits.", 422);
  }
}

function cleanName(name: string): string {
  const out = name.trim().replace(/\s+/g, " ").slice(0, 40);
  if (!out) throw new OwnerAuthError("Enter the staff member’s name.", 422);
  return out;
}

/** `restaurantId`: the branch being managed; pages opened before branches existed send none. */
async function ownerContext(ownerUid: string, restaurantId?: string) {
  let query = getServiceClient().from("restaurants").select("id, name").eq("owner_id", ownerUid);
  if (restaurantId) query = query.eq("id", restaurantId);
  const [account, restaurants] = await Promise.all([
    loadAccount(ownerUid),
    query.order("created_at", { ascending: true }).limit(1),
  ]);
  throwIfError(restaurants.error);
  const restaurant = restaurants.data?.[0];
  if (!restaurant) {
    throw new OwnerAuthError(restaurantId ? "Restaurant not found." : "Set up your restaurant first.", 404);
  }
  return {
    restaurantId: String(restaurant.id),
    restaurantName: String(restaurant.name ?? ""),
    modules: account.modules,
  };
}

type StaffRow = {
  id: string;
  restaurant_id: string;
  owner_id: string;
  name: string;
  role: string;
  active: boolean;
  modules: unknown;
  last_login_at: string | null;
  created_at: string;
};

function mapStaff(row: Partial<StaffRow>): StaffMember {
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    role: isStaffRole(row.role) ? row.role : "waiter",
    active: row.active === true,
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : undefined,
    createdAt: String(row.created_at ?? ""),
  };
}

async function staffRowsFor(restaurantId: string): Promise<StaffRow[]> {
  const { data, error } = await getServiceClient()
    .from("staff")
    .select("*")
    .eq("restaurant_id", restaurantId);
  throwIfError(error);
  return (data ?? []) as StaffRow[];
}

export async function listStaff(ownerUid: string, restaurantId?: string) {
  const ctx = await ownerContext(ownerUid, restaurantId);
  const rows = await staffRowsFor(ctx.restaurantId);
  return {
    restaurantId: ctx.restaurantId,
    staff: rows.map(mapStaff).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function createStaff(
  ownerUid: string,
  input: { name: string; role: StaffRole; pin: string; restaurantId?: string },
): Promise<StaffMember> {
  const name = cleanName(input.name);
  assertPin(input.pin);
  const ctx = await ownerContext(ownerUid, input.restaurantId);
  const existing = await staffRowsFor(ctx.restaurantId);
  if (existing.length >= MAX_STAFF) {
    throw new OwnerAuthError(`You can add up to ${MAX_STAFF} staff.`, 409);
  }
  if (existing.some((r) => String(r.name).toLowerCase() === name.toLowerCase())) {
    throw new OwnerAuthError("Someone with this name is already on your staff list.", 409);
  }

  const db = getServiceClient();
  const created = await db.auth.admin.createUser({
    email: `st-${randomBytes(10).toString("hex")}@${STAFF_EMAIL_DOMAIN}`,
    password: randomBytes(24).toString("base64url"),
    email_confirm: true,
    app_metadata: { staff: true, restaurant_id: ctx.restaurantId, owner_id: ownerUid },
    user_metadata: { name },
  });
  if (created.error || !created.data.user) {
    throw new Error(created.error?.message ?? "Could not create the staff login.");
  }
  const id = created.data.user.id;
  const timestamp = nowIso();

  try {
    const staff = await db.from("staff").insert({
      id,
      restaurant_id: ctx.restaurantId,
      owner_id: ownerUid,
      name,
      role: input.role,
      active: true,
      modules: staffModules(input.role, ctx.modules),
      created_at: timestamp,
      updated_at: timestamp,
    });
    throwIfError(staff.error);
    const secret = await db.from("staff_secrets").insert({
      id,
      ...(await hashPin(input.pin)),
      failed_attempts: 0,
      locked_until: null,
    });
    throwIfError(secret.error);
  } catch (err) {
    // Don't leave a half-made login behind (cascades to the staff rows).
    await db.auth.admin.deleteUser(id).catch(() => undefined);
    throw err;
  }

  return mapStaff({ id, name, role: input.role, active: true, created_at: timestamp });
}

async function ownedStaff(ownerUid: string, staffId: string): Promise<StaffRow> {
  const { data, error } = await getServiceClient()
    .from("staff")
    .select("*")
    .eq("id", staffId)
    .maybeSingle();
  throwIfError(error);
  if (!data || data.owner_id !== ownerUid) {
    throw new OwnerAuthError("Staff member not found.", 404);
  }
  return data as StaffRow;
}

/** Force any open session for this staff member to sign in again. */
async function revokeSessions(staffId: string) {
  const { error } = await getServiceClient().rpc("revoke_user_sessions", {
    p_uid: staffId,
  });
  if (error) console.error("[staff] revoke sessions failed", error);
}

export async function updateStaff(
  ownerUid: string,
  staffId: string,
  patch: { name?: string; role?: StaffRole; pin?: string; active?: boolean },
): Promise<StaffMember> {
  const row = await ownedStaff(ownerUid, staffId);
  const ctx = await ownerContext(ownerUid);
  const db = getServiceClient();
  const update: Record<string, unknown> = { updated_at: nowIso() };
  if (patch.name !== undefined) update.name = cleanName(patch.name);
  const role = patch.role ?? (isStaffRole(row.role) ? row.role : "waiter");
  if (patch.role !== undefined) update.role = patch.role;
  update.modules = staffModules(role, ctx.modules);
  if (patch.active !== undefined) update.active = patch.active;
  if (patch.pin !== undefined) assertPin(patch.pin);

  const res = await db.from("staff").update(update).eq("id", staffId);
  throwIfError(res.error);

  if (patch.pin !== undefined) {
    const secret = await db
      .from("staff_secrets")
      .upsert({ id: staffId, ...(await hashPin(patch.pin)), failed_attempts: 0, locked_until: null });
    throwIfError(secret.error);
  }
  if (patch.active === false || patch.pin !== undefined || patch.role !== undefined) {
    await revokeSessions(staffId);
  }
  return mapStaff({ ...row, ...update } as StaffRow);
}

export async function deleteStaff(ownerUid: string, staffId: string): Promise<void> {
  await ownedStaff(ownerUid, staffId);
  // Deleting the auth user removes the staff and staff_secrets rows too.
  const { error } = await getServiceClient().auth.admin.deleteUser(staffId);
  if (error) throw new Error(error.message);
}

async function restaurantByCode(code: string) {
  const slug = slugify(code);
  if (!slug) throw new OwnerAuthError("Enter your restaurant code.", 422);
  const db = getServiceClient();
  const { data: restaurant, error } = await db
    .from("restaurants")
    .select("id, name, owner_id")
    .eq("slug", slug)
    .maybeSingle();
  throwIfError(error);
  if (!restaurant) throw new OwnerAuthError("No restaurant with that code.", 404);
  const ownerId = String(restaurant.owner_id ?? "");
  const { modules, suspended } = await loadAccount(ownerId);
  if (suspended || !modules.staff) {
    throw new OwnerAuthError("Staff logins aren’t switched on for this restaurant.", 403);
  }
  return { id: String(restaurant.id), name: String(restaurant.name ?? ""), ownerId, modules };
}

/** Names to tap on the staff login screen. No PINs, no roles' secrets. */
export async function staffRoster(code: string) {
  const restaurant = await restaurantByCode(code);
  const rows = await staffRowsFor(restaurant.id);
  return {
    restaurantName: restaurant.name,
    staff: rows
      .filter((r) => r.active === true)
      .map((r) => ({ id: r.id, name: String(r.name ?? ""), role: r.role }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * Count this try before looking at the PIN, in one database step, so many
 * guesses sent at once can't get past the lock. A right PIN clears the count.
 */
async function bookPinAttempt(
  staffId: string,
  secret: { failed_attempts: number; locked_until: string | null },
): Promise<void> {
  const db = getServiceClient();
  const booked = await db.rpc("take_pin_attempt", {
    p_staff_id: staffId,
    p_max: STAFF_MAX_PIN_ATTEMPTS,
    p_lock_minutes: STAFF_LOCK_MINUTES,
  });
  let waitSeconds = Number(booked.data ?? 0);
  if (booked.error) {
    // PGRST202: the newest SQL file hasn't been run yet. Count it from here.
    if (booked.error.code !== "PGRST202") throwIfError(booked.error);
    const until = secret.locked_until ? Date.parse(secret.locked_until) : 0;
    waitSeconds = Math.max(0, (until - Date.now()) / 1000);
    if (!waitSeconds) {
      const failed = Number(secret.failed_attempts ?? 0) + 1;
      const lock = failed >= STAFF_MAX_PIN_ATTEMPTS;
      const res = await db
        .from("staff_secrets")
        .update({
          failed_attempts: lock ? 0 : failed,
          locked_until: lock ? new Date(Date.now() + STAFF_LOCK_MINUTES * 60_000).toISOString() : null,
        })
        .eq("id", staffId);
      throwIfError(res.error);
    }
  }
  if (waitSeconds > 0) {
    throw new OwnerAuthError(
      `Too many wrong PINs. Try again in ${Math.ceil(waitSeconds / 60)} min, or ask the owner to reset it.`,
      429,
    );
  }
}

/**
 * Check a PIN and hand back a one-time token hash. The browser exchanges it
 * for a session with `supabase.auth.verifyOtp({ token_hash, type: "magiclink" })`.
 */
export async function staffLogin(input: {
  code: string;
  staffId: string;
  pin: string;
}): Promise<string> {
  const restaurant = await restaurantByCode(input.code);
  const db = getServiceClient();
  const [staffRes, secretRes] = await Promise.all([
    db.from("staff").select("*").eq("id", input.staffId).maybeSingle(),
    db.from("staff_secrets").select("*").eq("id", input.staffId).maybeSingle(),
  ]);
  throwIfError(staffRes.error);
  throwIfError(secretRes.error);
  const staff = staffRes.data as StaffRow | null;
  const secret = secretRes.data as
    | { pin_hash: string; pin_salt: string; failed_attempts: number; locked_until: string | null }
    | null;
  if (
    !staff ||
    !secret ||
    staff.restaurant_id !== restaurant.id ||
    staff.active !== true ||
    !isStaffRole(staff.role)
  ) {
    throw new OwnerAuthError("Wrong name or PIN.", 401);
  }

  await bookPinAttempt(input.staffId, secret);
  if (
    !STAFF_PIN_PATTERN.test(input.pin) ||
    !(await pinMatches(input.pin, String(secret.pin_hash), String(secret.pin_salt)))
  ) {
    throw new OwnerAuthError("Wrong name or PIN.", 401);
  }

  const modules = staffModules(staff.role, restaurant.modules);
  const timestamp = nowIso();
  const [secretUpdate, staffUpdate, authUser] = await Promise.all([
    db.from("staff_secrets").update({ failed_attempts: 0, locked_until: null }).eq("id", input.staffId),
    db.from("staff").update({ modules, last_login_at: timestamp, updated_at: timestamp }).eq("id", input.staffId),
    db.auth.admin.getUserById(input.staffId),
  ]);
  throwIfError(secretUpdate.error);
  throwIfError(staffUpdate.error);
  const email = authUser.data.user?.email;
  if (authUser.error || !email) {
    throw new OwnerAuthError("This staff login is broken. Ask the owner to remove and re-add you.", 409);
  }

  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) {
    throw new Error(link.error?.message ?? "Could not start the staff session.");
  }
  return tokenHash;
}
