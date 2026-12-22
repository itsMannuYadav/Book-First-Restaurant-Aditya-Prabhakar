import { X } from "lucide-react";

/**
 * The ✕ of every window on the guest menu. Lights up as the window leaves.
 * White on a dark disc with a light rim, so it reads on any photo or theme.
 */
export function SheetClose({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-touch="close"
      className="mm-sheet-close grid size-11 shrink-0 place-items-center rounded-full border-2 border-white/80 bg-black/75 text-white shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
    >
      <X className="size-5" strokeWidth={2.75} aria-hidden />
    </button>
  );
}
