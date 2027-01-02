const COLOURS = ["bg-brand", "bg-emerald-500", "bg-sky-500", "bg-amber-400", "bg-primary"];

/** Falls once over the box it stands in. */
export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full overflow-hidden motion-reduce:hidden">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className={`plan-confetti absolute -top-4 block ${i % 3 ? "h-3 w-1.5" : "size-2 rounded-full"} ${COLOURS[i % COLOURS.length]}`}
          style={{ left: `${(i * 37) % 100}%`, animationDelay: `${0.15 + (i % 9) * 0.09}s`, animationDuration: `${1.7 + (i % 5) * 0.25}s` }}
        />
      ))}
    </div>
  );
}
