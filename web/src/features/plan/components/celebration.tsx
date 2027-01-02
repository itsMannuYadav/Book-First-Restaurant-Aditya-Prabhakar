"use client";

import { Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const COLOURS = ["bg-brand", "bg-emerald-500", "bg-sky-500", "bg-amber-400", "bg-primary"];

/** A moment worth stopping for: paid, trial on, menu live. */
export function Celebration({
  open,
  onClose,
  title,
  body,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="overflow-hidden px-6 pt-10 pb-6 text-center">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden motion-reduce:hidden">
          {Array.from({ length: 26 }, (_, i) => (
            <span
              key={i}
              className={`plan-confetti absolute -top-4 block ${i % 3 ? "h-3 w-1.5" : "size-2 rounded-full"} ${COLOURS[i % COLOURS.length]}`}
              style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.09}s`, animationDuration: `${1.7 + (i % 5) * 0.25}s` }}
            />
          ))}
        </div>
        <span className="mm-tick relative mx-auto grid size-20 place-items-center rounded-full bg-emerald-600 text-white">
          <Check className="size-10" strokeWidth={3} aria-hidden />
        </span>
        <DialogTitle className="relative pr-0 text-[1.75rem] text-balance">{title}</DialogTitle>
        <DialogDescription className="relative text-base">{body}</DialogDescription>
        <div className="relative mt-2 flex flex-col gap-2">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
