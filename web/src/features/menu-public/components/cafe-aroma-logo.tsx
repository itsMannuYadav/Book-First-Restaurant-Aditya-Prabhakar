import { cn } from "@/lib/utils";

/**
 * Logo of the sample café. Drawn in the page rather than loaded as a picture,
 * so it wears the colours of whichever menu theme it sits in (`--logo-*` in
 * globals.css). Decorative: the café's name is always written next to it.
 */
export function CafeAromaLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden
      className={cn("rounded-full *:transition-[fill,stroke] *:duration-500", className)}
      strokeLinecap="round"
    >
      <circle cx="60" cy="60" r="60" fill="var(--logo-back)" />
      <circle cx="60" cy="60" r="53" fill="none" stroke="var(--logo-line)" strokeWidth="1.8" />
      <path
        d="M48 50c-7-7 6-11 0-20M61 50c-8-9 8-15 0-27M74 50c-7-7 6-11 0-20"
        fill="none"
        stroke="var(--logo-line)"
        strokeWidth="5"
      />
      <path d="M33 57h56c0 21-9 33-28 33S33 78 33 57z" fill="var(--logo-cup)" />
      <path d="M87 62c10-3 15 2 13 9-2 7-9 10-17 9" fill="none" stroke="var(--logo-cup)" strokeWidth="5" />
      <path d="M61 82c-9-5-9-14 0-19 9 5 9 14 0 19z" fill="var(--logo-bean)" />
      <path d="M61 65c-3 5 3 9 0 15" fill="none" stroke="var(--logo-cup)" strokeWidth="2" />
      <path d="M39 96h44" stroke="var(--logo-line)" strokeWidth="4" />
    </svg>
  );
}
