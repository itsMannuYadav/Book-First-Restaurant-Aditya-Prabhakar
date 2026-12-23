"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LocalBillsList } from "@/features/billing/components/bills-list";
import { Receipt } from "@/features/billing/components/receipt";
import { useDemo } from "@/features/demo/demo-provider";
import type { Bill } from "@/types";

export default function DemoBillingPage() {
  const { bills, restaurant } = useDemo();
  const [open, setOpen] = useState<Bill | null>(null);
  return (
    <>
      <LocalBillsList bills={bills} currency={restaurant.currency} onOpen={setOpen} />
      {open ? (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{open.billLabel}</DialogTitle>
            </DialogHeader>
            <div className="rounded-xl bg-muted p-4">
              <div className="mx-auto max-w-72">
                <Receipt bill={open} />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
