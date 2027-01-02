"use client";

import { Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Confetti } from "@/features/plan/components/confetti";

/** A moment worth stopping for: paid, menu live. */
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
        <Confetti />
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
