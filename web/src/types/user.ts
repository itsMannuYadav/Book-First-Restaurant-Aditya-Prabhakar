import type { AddOnStates, ModulePreset, OwnerModules } from "./entitlements";

export type AccountStatus = "pending" | "active" | "suspended";

export type UserRole = "owner" | "admin" | "staff";

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  /** Per-owner module access. Always populated by the mappers (defaults to `core`). */
  modules: OwnerModules;
  /** Preset the flags currently match, or "custom". */
  modulePreset: ModulePreset;
  /** Trial / payment state of each paid add-on. */
  addOns: AddOnStates;
  modulesUpdatedAt?: string;
  modulesUpdatedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  suspendReason?: string;
  createdAt: string;
  updatedAt: string;
}
