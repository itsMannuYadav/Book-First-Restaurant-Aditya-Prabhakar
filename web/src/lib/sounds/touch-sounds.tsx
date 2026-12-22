"use client";

import { useTouchSounds } from "@/lib/sounds/use-touch-sounds";

/** Turns touch sounds on for a page that is rendered on the server. */
export function TouchSounds() {
  useTouchSounds();
  return null;
}
