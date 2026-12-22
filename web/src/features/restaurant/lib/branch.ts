import { kvSet } from "@/lib/offline/db";
import { isOnline } from "@/lib/offline/connection";
import { ROUTES } from "@/constants/routes";
import type { Restaurant } from "@/types";

const keyFor = (uid: string) => `branch:${uid}`;

/**
 * The branch this owner works on here. Each tab keeps its own, so choosing
 * another one in a second tab never moves an order that is being typed in.
 */
export function chosenBranch(uid: string): string | null {
  try {
    return window.sessionStorage.getItem(keyFor(uid)) ?? window.localStorage.getItem(keyFor(uid));
  } catch {
    return null;
  }
}

/** The page to land on: a list stays open, one bill of the old branch doesn't. */
export function pageAfterSwitch(pathname: string, online: boolean): string {
  return online ? `/${pathname.split("/")[1] ?? ""}` : ROUTES.tables;
}

/** Opens a branch. A full load, so nothing of the last one stays on screen. */
export function openBranch(uid: string, id: string, page = pageAfterSwitch(window.location.pathname, isOnline())): void {
  try {
    window.sessionStorage.setItem(keyFor(uid), id);
    window.localStorage.setItem(keyFor(uid), id);
  } catch {
    // Storage blocked: the first branch opens again.
  }
  window.location.assign(page);
}

/** This device's saved list doesn't have the new branch, so don't show it. */
export const forgetBranchList = (uid: string) => kvSet(`restaurants:${uid}`, undefined);

/** Two branches may carry the same name; then the address tells them apart. */
export function branchLabel(branch: Restaurant, all: Restaurant[]): string {
  const same = all.some((other) => other.id !== branch.id && other.name === branch.name);
  return same ? `${branch.name} · ${branch.address || branch.slug}` : branch.name;
}

/** Same number as in the database (limit_restaurants). */
export const MAX_BRANCHES = 5;

/** Sent on `window` after a branch's details were saved. */
export const BRANCH_CHANGED = "mymenu:branch-changed";
