import { UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, icon: Icon = UtensilsCrossed, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-tint text-primary">
        <Icon className="size-7" aria-hidden />
      </span>
      <h3 className="mt-4 font-heading text-xl font-semibold text-foreground">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}
