import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { nowIso, slugify } from "@/lib/utils/string";
import { normalizeModules } from "@/constants/modules";
import {
  MAX_STAFF,
  STAFF_LOCK_MINUTES,
  STAFF_MAX_PIN_ATTEMPTS,
  STAFF_PIN_PATTERN,
  isStaffRole,
  staffModules,
  type StaffRole,
} from "@/constants/staff";
import { OwnerAuthError } from "@/lib/owner/auth";
import type { OwnerModules } from "@/types";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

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
  return { pinHash: hash.toString("hex"), pinSalt: salt.toString("hex") };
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

async function ownerContext(ownerUid: string) {
  const db = getAdminDb();
  const [userSnap, restaurants] = await Promise.all([
    db.collection(COLLECTIONS.users).doc(ownerUid).get(),
    db.collection(COLLECTIONS.restaurants).where("ownerId", "==", ownerUid).limit(1).get(),
  ]);
  const restaurant = restaurants.docs[0];
  if (!restaurant) throw new OwnerAuthError("Set up your restaurant first.", 404);
  return {
    restaurantId: restaurant.id,
    restaurantName: String(restaurant.data().name ?? ""),
    modules: normalizeModules(userSnap.data()?.modules as Partial<OwnerModules>),
  };
}

function mapStaff(id: string, data: Record<string, unknown>): StaffMember {
  return {
    id,
    name: String(data.name ?? ""),
    role: isStaffRole(data.role) ? data.role : "waiter",
    active: data.active === true,
    lastLoginAt: data.lastLoginAt ? String(data.lastLoginAt) : undefined,
    createdAt: String(data.createdAt ?? ""),
  };
}

async function staffDocsFor(restaurantId: string) {
  return getAdminDb()
    .collection(COLLECTIONS.staff)
    .where("restaurantId", "==", restaurantId)
    .get();
}

export async function listStaff(ownerUid: string) {
  const ctx = await ownerContext(ownerUid);
  const snap = await staffDocsFor(ctx.restaurantId);
  return {
    restaurantId: ctx.restaurantId,
    staff: snap.docs
      .map((d) => mapStaff(d.id, d.data()))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function createStaff(
  ownerUid: string,
  input: { name: string; role: StaffRole; pin: string },
): Promise<StaffMember> {
  const name = cleanName(input.name);
  assertPin(input.pin);
  const ctx = await ownerContext(ownerUid);
  const existing = await staffDocsFor(ctx.restaurantId);
  if (existing.size >= MAX_STAFF) {
    throw new OwnerAuthError(`You can add up to ${MAX_STAFF} staff.`, 409);
  }
  if (existing.docs.some((d) => String(d.data().name).toLowerCase() === name.toLowerCase())) {
    throw new OwnerAuthError("Someone with this name is already on your staff list.", 409);
  }

  const id = `st_${randomBytes(10).toString("hex")}`;
  const timestamp = nowIso();
  const db = getAdminDb();
  const batch = db.batch();
  batch.set(db.collection(COLLECTIONS.staff).doc(id), {
    restaurantId: ctx.restaurantId,
    ownerId: ownerUid,
    name,
    role: input.role,
    active: true,
    modules: staffModules(input.role, ctx.modules),
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  batch.set(db.collection(COLLECTIONS.staffSecrets).doc(id), {
    ...(await hashPin(input.pin)),
    failedAttempts: 0,
    lockedUntil: null,
  });
  await batch.commit();
  return mapStaff(id, { name, role: input.role, active: true, createdAt: timestamp });
}

async function ownedStaffRef(ownerUid: string, staffId: string) {
  const ref = getAdminDb().collection(COLLECTIONS.staff).doc(staffId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.ownerId !== ownerUid) {
    throw new OwnerAuthError("Staff member not found.", 404);
  }
  return { ref, data: snap.data() ?? {} };
}

/** Force any open session for this staff member to sign in again. */
async function revokeSessions(staffId: string) {
  try {
    await getAdminAuth().revokeRefreshTokens(staffId);
  } catch {
    // The auth user only exists after their first login.
  }
}

export async function updateStaff(
  ownerUid: string,
  staffId: string,
  patch: { name?: string; role?: StaffRole; pin?: string; active?: boolean },
): Promise<StaffMember> {
  const { ref, data } = await ownedStaffRef(ownerUid, staffId);
  const ctx = await ownerContext(ownerUid);
  const update: Record<string, unknown> = { updatedAt: nowIso() };
  if (patch.name !== undefined) update.name = cleanName(patch.name);
  const role = patch.role ?? (isStaffRole(data.role) ? data.role : "waiter");
  if (patch.role !== undefined) update.role = patch.role;
  update.modules = staffModules(role, ctx.modules);
  if (patch.active !== undefined) update.active = patch.active;
  await ref.update(update);

  if (patch.pin !== undefined) {
    assertPin(patch.pin);
    await getAdminDb()
      .collection(COLLECTIONS.staffSecrets)
      .doc(staffId)
      .set({ ...(await hashPin(patch.pin)), failedAttempts: 0, lockedUntil: null });
  }
  if (patch.active === false || patch.pin !== undefined || patch.role !== undefined) {
    await revokeSessions(staffId);
  }
  return mapStaff(staffId, { ...data, ...update });
}

export async function deleteStaff(ownerUid: string, staffId: string): Promise<void> {
  const { ref } = await ownedStaffRef(ownerUid, staffId);
  const db = getAdminDb();
  const batch = db.batch();
  batch.delete(ref);
  batch.delete(db.collection(COLLECTIONS.staffSecrets).doc(staffId));
  await batch.commit();
  try {
    await getAdminAuth().deleteUser(staffId);
  } catch {
    // Never signed in — no auth user to remove.
  }
}

async function restaurantByCode(code: string) {
  const slug = slugify(code);
  if (!slug) throw new OwnerAuthError("Enter your restaurant code.", 422);
  const snap = await getAdminDb()
    .collection(COLLECTIONS.restaurants)
    .where("slug", "==", slug)
    .limit(1)
    .get();
  const doc = snap.docs[0];
  if (!doc) throw new OwnerAuthError("No restaurant with that code.", 404);
  const ownerId = String(doc.data().ownerId ?? "");
  const owner = await getAdminDb().collection(COLLECTIONS.users).doc(ownerId).get();
  const modules = normalizeModules(owner.data()?.modules as Partial<OwnerModules>);
  if (!modules.staff) {
    throw new OwnerAuthError("Staff logins aren’t switched on for this restaurant.", 403);
  }
  return { id: doc.id, name: String(doc.data().name ?? ""), ownerId, modules };
}

/** Names to tap on the staff login screen. No PINs, no roles' secrets. */
export async function staffRoster(code: string) {
  const restaurant = await restaurantByCode(code);
  const snap = await staffDocsFor(restaurant.id);
  return {
    restaurantName: restaurant.name,
    staff: snap.docs
      .filter((d) => d.data().active === true)
      .map((d) => ({ id: d.id, name: String(d.data().name ?? ""), role: d.data().role }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Check a PIN and hand back a Firebase custom token for this staff member. */
export async function staffLogin(input: {
  code: string;
  staffId: string;
  pin: string;
}): Promise<string> {
  const restaurant = await restaurantByCode(input.code);
  const db = getAdminDb();
  const staffRef = db.collection(COLLECTIONS.staff).doc(input.staffId);
  const secretRef = db.collection(COLLECTIONS.staffSecrets).doc(input.staffId);
  const [staffSnap, secretSnap] = await Promise.all([staffRef.get(), secretRef.get()]);
  const staff = staffSnap.data();
  const secret = secretSnap.data();
  if (
    !staff ||
    !secret ||
    staff.restaurantId !== restaurant.id ||
    staff.active !== true ||
    !isStaffRole(staff.role)
  ) {
    throw new OwnerAuthError("Wrong name or PIN.", 401);
  }

  const lockedUntil = secret.lockedUntil ? Date.parse(String(secret.lockedUntil)) : 0;
  if (lockedUntil > Date.now()) {
    const mins = Math.ceil((lockedUntil - Date.now()) / 60_000);
    throw new OwnerAuthError(
      `Too many wrong PINs. Try again in ${mins} min, or ask the owner to reset it.`,
      429,
    );
  }

  const ok =
    STAFF_PIN_PATTERN.test(input.pin) &&
    (await pinMatches(input.pin, String(secret.pinHash), String(secret.pinSalt)));
  if (!ok) {
    const failed = Number(secret.failedAttempts ?? 0) + 1;
    const lock = failed >= STAFF_MAX_PIN_ATTEMPTS;
    await secretRef.update({
      failedAttempts: lock ? 0 : failed,
      lockedUntil: lock
        ? new Date(Date.now() + STAFF_LOCK_MINUTES * 60_000).toISOString()
        : null,
    });
    throw new OwnerAuthError("Wrong name or PIN.", 401);
  }

  const modules = staffModules(staff.role, restaurant.modules);
  const timestamp = nowIso();
  await Promise.all([
    secretRef.update({ failedAttempts: 0, lockedUntil: null }),
    staffRef.update({ modules, lastLoginAt: timestamp, updatedAt: timestamp }),
  ]);

  return getAdminAuth().createCustomToken(input.staffId, {
    staff: true,
    restaurantId: restaurant.id,
    ownerId: restaurant.ownerId,
    staffRole: staff.role,
    modules,
  });
}
