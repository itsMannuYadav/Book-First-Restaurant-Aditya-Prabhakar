import { BRAND } from "@/constants/brand";
import { BUSINESS } from "@/constants/business";

/** Names the parent company and the support address at the bottom of a public page. */
export function ParentCredit({ className }: { className?: string }) {
  return (
    <p className={className}>
      {BRAND.name} is a product of{" "}
      <a href={BUSINESS.website} className="inline-block py-1 underline underline-offset-2 hover:text-foreground">
        {BUSINESS.legalName}
      </a>{" "}
      · Support:{" "}
      <a href={`mailto:${BUSINESS.email}`} className="inline-block py-1 underline underline-offset-2 hover:text-foreground">
        {BUSINESS.email}
      </a>
    </p>
  );
}
