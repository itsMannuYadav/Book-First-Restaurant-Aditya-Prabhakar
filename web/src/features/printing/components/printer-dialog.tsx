"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROUTES } from "@/constants/routes";
import { canUse, chooseDevice, onWindows, type DeviceKind } from "@/features/printing/lib/device";
import { NO_PRINTER, SPEEDS, printSlip, savePrinterSetup, usePrinterSetup, type PrinterSetup } from "@/features/printing/lib/printer";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { Restaurant } from "@/types";

type Mode = PrinterSetup["mode"];

/**
 * Starts Chrome so that it prints without asking. Its own folder matters: if a
 * normal Chrome is already running, Windows would hand over to that one.
 */
const shortcut = (origin: string) =>
  `cmd /c start "" chrome --kiosk-printing --user-data-dir="%LOCALAPPDATA%\\MyMenuCounter" --app=${origin}${ROUTES.tables}`;

function Choice({ on, title, hint, onPick }: { on: boolean; title: string; hint: string; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={cn(
        "w-full rounded-xl border px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        on ? "border-primary bg-foreground/[0.04]" : "border-border hover:border-foreground/30",
      )}
    >
      <span className="block font-semibold">{title}</span>
      <span className="block text-sm text-muted-foreground">{hint}</span>
    </button>
  );
}

function Pick<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: Array<{ value: T; text: string }>; onPick: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">{label}</p>
      <div className="flex rounded-xl bg-muted p-1" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onPick(option.value)}
            className={cn(
              "h-10 flex-1 rounded-lg px-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              value === option.value ? "bg-card shadow-sm" : "text-muted-foreground",
            )}
          >
            {option.text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which printer this phone or computer uses. Kept on the device, not in the account. */
export function PrinterDialog({ restaurant, onClose }: { restaurant: Restaurant; onClose: () => void }) {
  const saved = usePrinterSetup();
  const [mode, setMode] = useState<Mode>(saved.mode);
  const [busy, setBusy] = useState(false);
  const windows = onWindows();
  const direct = canUse("serial") || canUse("usb");
  const ready = saved.mode === mode && mode !== "window";
  const keep = (next: Partial<PrinterSetup>) => savePrinterSetup({ ...saved, ...next });

  async function choose(kind: DeviceKind) {
    setBusy(true);
    try {
      const chosen = await chooseDevice(kind);
      if (chosen) keep({ mode: kind, cable: chosen.cable });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function pick(next: Mode) {
    setMode(next);
    // Turning it off needs no more steps.
    if (next === "window") savePrinterSetup({ ...NO_PRINTER, paper: saved.paper });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Printer")}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {t("Print bills and kitchen tickets with one tap, without the print window. This is only for the phone or computer you’re using now.")}
        </p>
        <div role="radiogroup" aria-label={t("Printer")} className="space-y-2">
          <Choice on={mode === "window"} title={t("Print window")} hint={t("The browser asks before every print.")} onPick={() => pick("window")} />
          {canUse("serial") ? (
            <Choice on={mode === "serial"} title={t("Bluetooth printer")} hint={t("Small receipt printers, 58 or 80 mm.")} onPick={() => pick("serial")} />
          ) : null}
          {canUse("usb") ? (
            <Choice on={mode === "usb"} title={t("USB printer")} hint={t("A receipt printer on a cable.")} onPick={() => pick("usb")} />
          ) : null}
          {windows ? (
            <Choice on={mode === "computer"} title={t("USB or network printer on Windows")} hint={t("Any printer that already works on this computer.")} onPick={() => pick("computer")} />
          ) : null}
        </div>
        {!direct && !windows ? (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm">
            {t("This browser can’t reach a printer by itself. Use Chrome on an Android phone or a computer.")}
          </p>
        ) : null}

        {mode === "computer" ? (
          <div className="space-y-3 rounded-xl bg-muted px-4 py-3 text-sm">
            <ol className="list-decimal space-y-2 pl-4">
              <li>{t("In Windows, open Settings, Printers & scanners. Turn off “Let Windows manage my default printer”, open your receipt printer and press “Set as default”.")}</li>
              <li>
                {t("Right-click on the desktop, choose New, then Shortcut. Paste this line and give it a name:")}
                <code className="mt-1.5 block rounded-lg bg-card px-3 py-2 text-xs break-all select-all">{shortcut(window.location.origin)}</code>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-1.5"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(shortcut(window.location.origin))
                      .then(() => toast.success(t("Copied")), () => toast.error(t("Couldn’t copy. Select the line and copy it.")))
                  }
                >
                  <Copy aria-hidden />
                  {t("Copy the line")}
                </Button>
              </li>
              <li>{t("Always open My Menu with that new icon. The first time, sign in, open Printer again and press the button below.")}</li>
            </ol>
          </div>
        ) : null}
        {mode === "serial" ? (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm">
            {t("Switch the printer on and pair it in this device’s Bluetooth settings first. The code is often 0000 or 1234.")}
          </p>
        ) : null}

        {mode === "window" ? (
          <Button size="lg" onClick={onClose}>{t("Close")}</Button>
        ) : (
          <>
            <Pick
              label={t("Paper width")}
              value={saved.paper}
              options={[{ value: "80", text: "80 mm" }, { value: "58", text: "58 mm" }]}
              onPick={(paper) => keep({ paper })}
            />
            {ready && mode === "serial" && saved.cable ? (
              <>
                <Pick label={t("Speed")} value={saved.baud} options={SPEEDS.map((n) => ({ value: n, text: String(n) }))} onPick={(baud) => keep({ baud })} />
                <p className="text-sm text-muted-foreground">{t("Only if strange signs come out: try another speed.")}</p>
              </>
            ) : null}
            {ready ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Button size="lg" onClick={() => void printSlip({ kind: "test" }, restaurant)}>{t("Print a test")}</Button>
                {mode === "computer" ? (
                  <Button size="lg" variant="outline" onClick={onClose}>{t("Close")}</Button>
                ) : (
                  <Button size="lg" variant="outline" disabled={busy} onClick={() => void choose(mode)}>{t("Choose another printer")}</Button>
                )}
              </div>
            ) : mode === "computer" ? (
              <Button size="lg" onClick={() => keep({ mode })}>{t("I opened it with the new icon")}</Button>
            ) : (
              <Button size="lg" disabled={busy} onClick={() => void choose(mode)}>{t("Choose printer")}</Button>
            )}
            {ready ? (
              <p className="text-sm text-muted-foreground">
                {mode === "computer"
                  ? t("If a print window still opens, My Menu wasn’t started with the new icon. Close it and use the icon.")
                  : t("If nothing comes out, turn the printer off and on, then choose it again.")}
              </p>
            ) : null}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
