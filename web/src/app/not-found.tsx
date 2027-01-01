import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-12 text-center">
      <div className="max-w-md">
        <BrandLogo className="mx-auto h-11" />
        <h1 className="mt-8 font-heading text-3xl font-semibold">This page isn’t here</h1>
        <p className="mt-3 text-muted-foreground">
          The link may be old or mistyped. If you scanned a code at a restaurant, please ask the staff for the menu.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={ROUTES.home} className={buttonVariants({ size: "lg" })}>
            Go to the home page
          </Link>
          <Link href={ROUTES.guides} className={buttonVariants({ size: "lg", variant: "outline" })}>
            Tools and guides
          </Link>
        </div>
      </div>
    </main>
  );
}
