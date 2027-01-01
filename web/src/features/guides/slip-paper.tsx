import type { ReactNode } from "react";

/** A receipt-sized preview. Printing the page prints only this. */
export function SlipPaper({ children }: { children: ReactNode }) {
  return (
    <div className="df-print-slip rounded-xl bg-muted p-4 print:bg-white print:p-0">
      <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } .guide-body > :not(.guide-tool), .guide-tool-form { display: none !important; } }`}</style>
      <div className="mx-auto w-full max-w-[80mm] bg-white p-3 font-mono text-[13px] leading-snug text-black shadow-sm print:max-w-none print:p-0 print:shadow-none">{children}</div>
    </div>
  );
}
