"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrinterDialog } from "@/features/printing/components/printer-dialog";
import type { Restaurant } from "@/types";
import { t } from "@/lib/i18n/owner";

/** Opens this device's printer setup. */
export function PrinterButton({ restaurant }: { restaurant: Restaurant }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Printer aria-hidden />
        {t("Printer")}
      </Button>
      {open ? <PrinterDialog restaurant={restaurant} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
