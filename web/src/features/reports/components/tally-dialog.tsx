"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { LEDGERS, saveXml, tallyLedgers, tallyVouchers, type Ledgers } from "@/features/reports/lib/tally";
import { t } from "@/lib/i18n/owner";
import type { Bill } from "@/types";

const KEY = "df:tally-ledgers";
const WHAT: Record<keyof Ledgers, string> = {
  cash: "Cash", upi: "UPI", card: "Card", other: "Other", credit: "Khata", sales: "Sales", cgst: "CGST", sgst: "SGST", round: "Round off",
};

function saved(): Ledgers {
  try {
    return { ...LEDGERS, ...(JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Ledgers>) };
  } catch {
    return LEDGERS;
  }
}

/** Two files for Tally: the accounts once, the bills every time. */
export function TallyDialog({ bills, paidBack, from, to, onClose }: { bills: Bill[]; paidBack: (CreditPaid & { id: string })[]; from: string; to: string; onClose: () => void }) {
  const [names, setNames] = useState(saved);
  const ready = Object.values(names).every((name) => name.trim());
  const days = `${from}${to === from ? "" : `-to-${to}`}`;
  function download(name: string, text: string) {
    window.localStorage.setItem(KEY, JSON.stringify(names));
    saveXml(name, text);
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Send to Tally")}</DialogTitle>
          <DialogDescription>
            {t("In Tally, open Import. The first time, import the ledgers, then the bills. After that, only the bills. Don’t import the same days twice.")}
          </DialogDescription>
        </DialogHeader>
        <details className="rounded-xl bg-muted p-4">
          <summary className="cursor-pointer font-semibold">{t("Ledger names in your Tally")}</summary>
          <p className="mt-2 text-sm text-muted-foreground">{t("Ask your accountant. If your Tally already has these ledgers, type the same names here.")}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {(Object.keys(WHAT) as (keyof Ledgers)[]).map((key) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`tally-${key}`}>{t(WHAT[key])}</Label>
                <Input id={`tally-${key}`} className="bg-card" maxLength={90} value={names[key]} onChange={(e) => setNames({ ...names, [key]: e.target.value })} />
              </div>
            ))}
          </div>
        </details>
        <Button size="lg" variant="outline" disabled={!ready} onClick={() => download("tally-ledgers", tallyLedgers(names))}>
          <Download aria-hidden />
          {t("Ledgers (first time only)")}
        </Button>
        <Button size="lg" disabled={!ready || !(bills.some((b) => b.status === "paid") || paidBack.length)} onClick={() => download(`tally-bills-${days}`, tallyVouchers(bills, paidBack, names))}>
          <Download aria-hidden />
          {t("Bills")}
        </Button>
        <p className="text-sm text-muted-foreground">{t("Only paid bills are included. An unpaid bill comes with the days it is paid in. Zomato and Swiggy orders are not included.")}</p>
      </DialogContent>
    </Dialog>
  );
}
