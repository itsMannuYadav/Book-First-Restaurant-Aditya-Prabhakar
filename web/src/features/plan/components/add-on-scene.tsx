import {
  BellRing,
  Boxes,
  Building2,
  CalendarClock,
  ChartColumn,
  ChefHat,
  Contact,
  NotebookText,
  QrCode,
  Receipt,
  Scale,
  Smartphone,
  Users,
  type LucideIcon,
} from "lucide-react";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey } from "@/types";

export const ADD_ON_ICONS: Record<AddOnKey, LucideIcon> = {
  orders: BellRing,
  billing: Receipt,
  staff: Users,
  khata: NotebookText,
  customers: Contact,
  stock: Boxes,
  reports: ChartColumn,
  branches: Building2,
  recipes: Scale,
  kitchen: ChefHat,
  bookings: CalendarClock,
  online: Smartphone,
};

const BACK: Record<AddOnKey, string> = {
  orders: "bg-brand-tint",
  billing: "bg-emerald-100",
  staff: "bg-sky-100",
  khata: "bg-amber-100",
  customers: "bg-brand-tint",
  stock: "bg-sky-100",
  reports: "bg-emerald-100",
  branches: "bg-stone-200",
  recipes: "bg-amber-100",
  kitchen: "bg-brand-tint",
  bookings: "bg-sky-100",
  online: "bg-emerald-100",
};

function Dot({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span className={cn("grid size-12 shrink-0 place-items-center rounded-full text-white", className)}>
      <Icon className="size-6" />
    </span>
  );
}

function Slip({ title, children, className }: { title?: string; children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("mm-drop-in rounded-xl bg-white px-3 py-2 text-xs leading-snug text-foreground shadow-[0_6px_16px_rgba(28,25,23,0.12)]", className)}>
      {title ? <b className="block text-sm">{title}</b> : null}
      {children}
    </span>
  );
}

const SCENES: Record<AddOnKey, () => React.ReactNode> = {
  orders: () => (
    <>
      <span className="mm-call rounded-full"><Dot icon={BellRing} className="bg-primary" /></span>
      <Slip title={t("Table 4")} className="-rotate-2">2 × Paneer Tikka<br />3 × Butter Naan</Slip>
    </>
  ),
  billing: () => (
    <>
      <Slip title="₹640" className="rotate-2">{t("Paid by UPI")}</Slip>
      <Dot icon={QrCode} className="bg-foreground" />
    </>
  ),
  staff: () => (
    <>
      <span className="flex -space-x-3">
        {["R", "S", "A"].map((letter, i) => (
          <span key={letter} className={cn("grid size-12 place-items-center rounded-full border-3 border-sky-100 text-base font-bold text-white", ["bg-sky-800", "bg-primary", "bg-emerald-700"][i])}>
            {letter}
          </span>
        ))}
      </span>
      <Slip title="PIN">● ● ● ●</Slip>
    </>
  ),
  khata: () => (
    <>
      <Dot icon={NotebookText} className="bg-amber-800" />
      <Slip title="Sharma ji" className="-rotate-2">{t("Owes you {amount}", { amount: "₹2,340" })}</Slip>
    </>
  ),
  customers: () => (
    <Slip title={t("1 stamp to a free chai")} className="rotate-2">
      <span className="mt-1.5 grid w-fit grid-cols-5 gap-1.5">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cn("size-4 rounded-full", i < 9 ? "bg-brand" : "border-2 border-dashed border-brand/60")} />
        ))}
      </span>
    </Slip>
  ),
  stock: () => (
    <>
      <Dot icon={Boxes} className="bg-sky-800" />
      <Slip title="Biryani" className="-rotate-2">{t("6 plates left")}</Slip>
    </>
  ),
  reports: () => (
    <Slip title={t("Busiest at 9 pm")} className="-rotate-1">
      <span className="mt-1.5 flex h-11 items-end gap-1.5">
        {[30, 48, 78, 100, 65].map((height) => (
          <span key={height} className="w-4 rounded-t bg-brand" style={{ height: `${height}%` }} />
        ))}
      </span>
    </Slip>
  ),
  branches: () => (
    <>
      <Slip title={t("Today")} className="-rotate-1">MG Road ₹48,200<br />Lake View ₹36,750</Slip>
      <Dot icon={Building2} className="bg-foreground" />
    </>
  ),
  recipes: () => (
    <>
      <Dot icon={Scale} className="bg-amber-800" />
      <Slip title="Dal Makhani" className="rotate-2">{t("Sells {amount}", { amount: "₹280" })}<br />{t("Costs you {amount}", { amount: "₹74" })}</Slip>
    </>
  ),
  kitchen: () => (
    <>
      <Dot icon={ChefHat} className="bg-primary" />
      <Slip title="Tandoor" className="-rotate-2">{t("Table 12")}<br />4 × Butter Naan</Slip>
    </>
  ),
  bookings: () => (
    <>
      <Dot icon={CalendarClock} className="bg-sky-800" />
      <Slip title={t("8:30 pm, 6 people")} className="rotate-2">{t("Table 9")}, Mehta</Slip>
    </>
  ),
  online: () => (
    <>
      <Slip title={t("{amount} paid", { amount: "₹1,280" })} className="-rotate-2">{t("Table 7")}</Slip>
      <Dot icon={Smartphone} className="bg-emerald-800" />
    </>
  ),
};

/** What the extra feels like in use, in one glance. Decoration only. */
export function AddOnScene({ addOn, className }: { addOn: AddOnKey; className?: string }) {
  return (
    <div aria-hidden className={cn("flex h-28 items-center justify-center gap-4 overflow-hidden", BACK[addOn], className)}>
      {SCENES[addOn]()}
    </div>
  );
}
