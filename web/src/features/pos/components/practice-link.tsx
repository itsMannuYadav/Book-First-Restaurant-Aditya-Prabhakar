import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { t } from "@/lib/i18n/owner";

export function PracticeLink() {
  return (
    <Link href={ROUTES.practice} className={buttonVariants({ variant: "outline" })}>
      <GraduationCap aria-hidden />
      {t("Practise")}
    </Link>
  );
}
