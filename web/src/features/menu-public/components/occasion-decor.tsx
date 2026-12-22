import type { OccasionId, SeasonId } from "@/lib/menu/occasions";

/**
 * Decorations for festivals and seasons: a garland across the top of the
 * menu and a few pieces drifting down once, then gone, so they never get in
 * the way of reading. Positions are worked out, not random. Reduced-motion
 * phones get the garland only (see globals.css).
 */

type Shape =
  | "flake" | "petal" | "splash" | "spark" | "star" | "crescent" | "leaf" | "drop"
  | "heart" | "kite" | "confetti" | "feather" | "mote";

const SHAPES: Record<Shape, React.ReactNode> = {
  flake: (
    <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M12 5.5 9.8 3.6M12 5.5l2.2-1.9M12 18.5l-2.2 1.9M12 18.5l2.2 1.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
  ),
  petal: <path d="M12 2c5 4 7 9 5 14-1 3-3 5-5 6-2-1-4-3-5-6C5 11 7 6 12 2Z" />,
  splash: <path d="M12 3c3 0 4 2 6 3s3 4 2 6 1 4-1 6-5 1-7 3-5-1-6-3-4-3-3-6 0-5 3-6 3-3 6-3Z" />,
  spark: <path d="M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11C8 11 11 8 12 1Z" />,
  star: <path d="m12 2 2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7L12 2Z" />,
  crescent: <path d="M16 2a10 10 0 1 0 6 14A8 8 0 0 1 16 2Z" />,
  leaf: <path d="M20 3C9 3 4 9 4 15c0 2 .6 3.5 1.5 4.5L3 22l1.4 1.4 2.6-2.6c1 .7 2.3 1.2 4 1.2C17 22 21 16 20 3Z" />,
  drop: <path d="M12 2c4 6 6 9 6 13a6 6 0 0 1-12 0c0-4 2-7 6-13Z" />,
  heart: <path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7-10 13Z" />,
  kite: <path d="m12 1 8 9-8 13L4 10l8-9Zm0 0v22M4 10h16" stroke="#fff" strokeWidth=".8" />,
  confetti: <rect x="8" y="4" width="8" height="16" rx="2" />,
  feather: <path d="M12 1c6 5 7 12 3 17l-2 5h-2l-2-5C5 13 6 6 12 1Zm0 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />,
  mote: <circle cx="12" cy="12" r="9" />,
};

type Fall = { shape: Shape; colors: string[] };

const FALL: Record<OccasionId | SeasonId, Fall> = {
  newyear: { shape: "confetti", colors: ["#f5c542", "#e84a7f", "#4aa3e8", "#58c28a"] },
  harvest: { shape: "kite", colors: ["#e4572e", "#f2a900", "#2e86ab", "#4c9f70"] },
  republic: { shape: "petal", colors: ["#ff8f1f", "#ffffff", "#1f9d55"] },
  valentine: { shape: "heart", colors: ["#e84a6f", "#f28ba3"] },
  holi: { shape: "splash", colors: ["#e6358b", "#f7b500", "#2fae66", "#2d8fe0", "#8a4be0"] },
  eid: { shape: "star", colors: ["#d9b44a", "#8fd3b6"] },
  bakrid: { shape: "crescent", colors: ["#d9b44a", "#9cc9e6"] },
  independence: { shape: "petal", colors: ["#ff8f1f", "#ffffff", "#1f9d55"] },
  rakhi: { shape: "spark", colors: ["#d63864", "#f2b632"] },
  janmashtami: { shape: "feather", colors: ["#1c8c8c", "#2f6fc4", "#d9a62e"] },
  ganesh: { shape: "petal", colors: ["#e2452b", "#f59a1b"] },
  onam: { shape: "petal", colors: ["#f5b301", "#ef6c1a", "#ffffff"] },
  navratri: { shape: "petal", colors: ["#d7263d", "#f7a600", "#c2378a"] },
  dussehra: { shape: "petal", colors: ["#f7a600", "#ef6c1a"] },
  diwali: { shape: "spark", colors: ["#ffce54", "#ff9d3c"] },
  christmas: { shape: "flake", colors: ["#ffffff", "#cfe6f5"] },
  winter: { shape: "flake", colors: ["#a9c9e2", "#d7e7f3"] },
  spring: { shape: "petal", colors: ["#f29bb7", "#f7c6d4"] },
  summer: { shape: "mote", colors: ["#f8d06b", "#fbe3a3"] },
  rainy: { shape: "drop", colors: ["#7fb3d5", "#a9cce3"] },
  autumn: { shape: "leaf", colors: ["#d1702a", "#b5482a", "#d9a02e"] },
};

/** What hangs from the garland. */
const HANG: Partial<Record<OccasionId, { colors: string[]; kind: "light" | "flower" | "lamp" | "flag" | "lantern" }>> = {
  newyear: { kind: "light", colors: ["#f5c542", "#e84a7f", "#4aa3e8"] },
  harvest: { kind: "flower", colors: ["#f2a900", "#ef6c1a"] },
  republic: { kind: "flag", colors: ["#ff8f1f", "#ffffff", "#1f9d55"] },
  valentine: { kind: "light", colors: ["#e84a6f", "#f28ba3"] },
  holi: { kind: "flag", colors: ["#e6358b", "#f7b500", "#2fae66", "#2d8fe0", "#8a4be0"] },
  eid: { kind: "lantern", colors: ["#d9b44a", "#2f9e78"] },
  bakrid: { kind: "lantern", colors: ["#d9b44a", "#3f83b8"] },
  independence: { kind: "flag", colors: ["#ff8f1f", "#ffffff", "#1f9d55"] },
  rakhi: { kind: "flower", colors: ["#d63864", "#f2b632"] },
  janmashtami: { kind: "flower", colors: ["#2f6fc4", "#d9a62e"] },
  ganesh: { kind: "flower", colors: ["#f59a1b", "#e2452b"] },
  onam: { kind: "flower", colors: ["#f5b301", "#ef6c1a"] },
  navratri: { kind: "flower", colors: ["#f7a600", "#d7263d"] },
  dussehra: { kind: "flower", colors: ["#f7a600", "#ef6c1a"] },
  diwali: { kind: "lamp", colors: ["#ffb52e"] },
  christmas: { kind: "light", colors: ["#e23b3b", "#2fa35b", "#f5c542"] },
};

export function FallingPieces({ look }: { look: OccasionId | SeasonId }) {
  const { shape, colors } = FALL[look];
  return (
    <div aria-hidden className="occasion-fall pointer-events-none fixed inset-0 z-40 overflow-hidden print:hidden">
      {Array.from({ length: 14 }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          fill="currentColor"
          className="absolute top-0"
          style={{
            left: `${(i * 37 + 5) % 96}%`,
            width: 10 + (i % 4) * 3,
            height: 10 + (i % 4) * 3,
            color: colors[i % colors.length],
            animationDuration: `${9 + (i % 5) * 1.6}s`,
            animationDelay: `${(i * 0.9) % 8}s`,
          }}
        >
          {SHAPES[shape]}
        </svg>
      ))}
    </div>
  );
}

function Hanging({ kind, color }: { kind: string; color: string }) {
  switch (kind) {
    case "flag":
      return <path d="M-9 0H9L0 15Z" fill={color} stroke="rgba(0,0,0,.12)" strokeWidth=".6" />;
    case "flower":
      return (
        <>
          {[0, 9, 17].map((y, i) => (
            <circle key={y} cy={y + 4} r={5.5 - i} fill={color} stroke="rgba(0,0,0,.12)" strokeWidth=".6" />
          ))}
        </>
      );
    case "lamp":
      return (
        <g className="occasion-glow">
          <path d="M0 2c4 4 3 8 0 9-3-1-4-5 0-9Z" fill="#ffe08a" />
          <path d="M-9 11H9c0 5-4 8-9 8s-9-3-9-8Z" fill="#c4572a" stroke={color} strokeWidth="1" />
        </g>
      );
    case "lantern":
      return (
        <g className="occasion-glow">
          <path d="M-4 2h8l3 6-3 9h-8l-3-9 3-6Z" fill={color} />
          <path d="M-2 6h4v8h-4z" fill="#fff3c4" />
          <path d="M0 17v5" stroke={color} strokeWidth="1.5" />
        </g>
      );
    default:
      return (
        <g className="occasion-glow">
          <path d="M-2 0h4v3h-4z" fill="#3b3b3b" />
          <ellipse cy="9" rx="4.5" ry="6.5" fill={color} />
        </g>
      );
  }
}

export function OccasionGarland({ occasion }: { occasion: OccasionId }) {
  const hang = HANG[occasion];
  if (!hang) return null;
  const count = 15;
  const strand = (
    <svg
      viewBox="0 0 600 62"
      preserveAspectRatio="xMidYMin slice"
      className="h-14 w-full shrink-0 sm:w-[600px]"
    >
      <path d="M0 4Q100 34 200 8T400 8T600 4" fill="none" stroke="var(--menu-accent)" strokeOpacity=".55" strokeWidth="1.5" />
      {Array.from({ length: count }, (_, i) => {
        const x = 20 + i * 40;
        const y = 12 + 7 * Math.sin((x / 200) * Math.PI);
        return (
          <g key={i} transform={`translate(${x} ${y.toFixed(1)})`} style={{ animationDelay: `${(i % 5) * 0.4}s` }}>
            <Hanging kind={hang.kind} color={hang.colors[i % hang.colors.length]} />
          </g>
        );
      })}
    </svg>
  );
  // One strand on a phone; repeated, not stretched, on wide screens.
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center overflow-hidden"
    >
      {strand}
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="hidden shrink-0 sm:block">
          {strand}
        </div>
      ))}
    </div>
  );
}
