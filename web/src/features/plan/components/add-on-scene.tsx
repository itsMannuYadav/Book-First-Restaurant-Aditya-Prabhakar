import { BellRing, Check, QrCode, Receipt, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AddOnKey } from "@/types";

export const ADD_ON_ICONS: Record<AddOnKey, LucideIcon> = {
  orders: BellRing,
  billing: Receipt,
  staff: Users,
};

const BACK: Record<AddOnKey, string> = {
  orders: "bg-brand-tint",
  billing: "bg-emerald-100",
  staff: "bg-sky-100",
};

/** What the add-on feels like in use, in one glance. Decoration only. */
export function AddOnScene({ addOn, className }: { addOn: AddOnKey; className?: string }) {
  const slip = "rounded-xl bg-white px-3 py-2 text-xs leading-snug text-foreground shadow-[0_6px_16px_rgba(28,25,23,0.12)]";
  return (
    <div aria-hidden className={cn("flex h-28 items-center justify-center gap-4 overflow-hidden", BACK[addOn], className)}>
      {addOn === "orders" ? (
        <>
          <span className="mm-call grid size-12 place-items-center rounded-full bg-primary text-white">
            <BellRing className="size-6" />
          </span>
          <span className={cn(slip, "mm-drop-in -rotate-2")}>
            <b className="block text-sm">Table 4</b>2 × Paneer Tikka
            <br />3 × Butter Naan
          </span>
        </>
      ) : addOn === "billing" ? (
        <>
          <span className={cn(slip, "mm-drop-in rotate-2")}>
            <span className="flex justify-between gap-6">
              Total <b className="text-sm">₹640</b>
            </span>
            <span className="mt-1 flex items-center gap-1 font-semibold text-emerald-800">
              <Check className="size-3.5" strokeWidth={3} /> UPI
            </span>
          </span>
          <span className="grid size-16 place-items-center rounded-2xl bg-foreground text-white">
            <QrCode className="size-10" />
          </span>
        </>
      ) : (
        <>
          <span className="flex -space-x-3">
            {["R", "S", "A"].map((letter, i) => (
              <span key={letter} className={cn("grid size-12 place-items-center rounded-full border-3 border-sky-100 text-base font-bold text-white", ["bg-sky-800", "bg-primary", "bg-emerald-700"][i])}>
                {letter}
              </span>
            ))}
          </span>
          <span className={cn(slip, "mm-drop-in")}>
            PIN
            <span className="mt-1 flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className="size-2.5 rounded-full bg-foreground" />
              ))}
            </span>
          </span>
        </>
      )}
    </div>
  );
}
