import { cn } from "@/lib/utils";
import type { MenuThemeId } from "@/types";

export type PreviewDish = { name: string; price: number; diet?: "veg" | "non-veg"; imageUrl?: string };

/**
 * A small phone showing the owner's own menu in a theme. It uses the guest
 * menu's real theme colours (`.menu-shell` variables) but is only a drawing:
 * it never loads the public page, so it doesn't count as a guest view.
 */
export function MenuPreview({
  theme,
  name,
  tagline,
  logoUrl,
  currency,
  dishes,
  className,
}: {
  theme: MenuThemeId;
  name: string;
  tagline?: string;
  logoUrl?: string;
  currency: string;
  dishes: PreviewDish[];
  className?: string;
}) {
  return (
    <div
      aria-hidden
      data-menu-theme={theme}
      className={cn(
        "menu-shell flex flex-col overflow-hidden rounded-[1.75rem] border-[5px] border-[#1c1917] bg-[var(--menu-page)] text-left text-[var(--menu-text)] shadow-[0_20px_40px_-16px_rgba(28,25,23,0.35)]",
        className,
      )}
    >
      <div className="flex flex-col items-center px-3 pt-5 pb-3 text-center">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage logo
          <img src={logoUrl} alt="" className="size-11 rounded-full object-cover" />
        ) : (
          <span className="menu-heading grid size-11 place-items-center rounded-full border border-[var(--menu-border)] bg-[var(--menu-card)] text-lg font-bold text-[var(--menu-accent)]">
            {(name.trim()[0] ?? "?").toUpperCase()}
          </span>
        )}
        <span className="menu-heading mt-2 line-clamp-2 text-base leading-tight font-bold break-words text-[var(--menu-accent)]">
          {name}
        </span>
        {tagline ? (
          <span className="mt-1 line-clamp-2 text-[10px] leading-snug text-[var(--menu-muted)]">{tagline}</span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-2.5 pb-3">
        {dishes.length === 0
          ? [60, 45, 70, 50].map((width, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl border border-[var(--menu-border-muted)] bg-[var(--menu-card)] px-2.5 py-3"
              >
                <span className="h-2 rounded-full bg-[var(--menu-muted)] opacity-30" style={{ width: `${width}%` }} />
                <span className="h-2 w-6 rounded-full bg-[var(--menu-accent)] opacity-50" />
              </div>
            ))
          : null}
        {dishes.slice(0, 4).map((dish, i) => (
          <div
            key={i}
            className="flex items-center gap-2 rounded-xl border border-[var(--menu-border-muted)] bg-[var(--menu-card)] px-2.5 py-2"
          >
            {dish.diet ? (
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: dish.diet === "veg" ? "var(--menu-veg)" : "var(--menu-nonveg)" }}
              />
            ) : null}
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">{dish.name}</span>
            <span className="shrink-0 text-[11px] font-bold text-[var(--menu-accent)]">
              {currency}
              {dish.price}
            </span>
            {dish.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage photo
              <img src={dish.imageUrl} alt="" className="size-7 shrink-0 rounded-md object-cover" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
