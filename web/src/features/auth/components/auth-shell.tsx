import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ROUTES } from "@/constants/routes";

/** `plain` drops the owner pitch: staff only need the sign-in card. */
export function AuthShell({ children, plain = false }: { children: React.ReactNode; plain?: boolean }) {
  if (plain) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background px-4 py-8">
        <Link href={ROUTES.home}>
          <BrandLogo className="h-11" />
        </Link>
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgba(28,25,23,0.05)] sm:p-8">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen overflow-hidden bg-[#11100e]">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 0% 0%, rgba(212,175,55,0.16), transparent 55%), radial-gradient(ellipse 50% 40% at 100% 100%, rgba(255,245,220,0.05), transparent), linear-gradient(165deg, #0d0c0b, #171511 50%, #10100e)",
        }}
      />

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-8 lg:flex-row lg:items-center lg:gap-16">
        <div className="mb-10 hidden max-w-md flex-1 lg:mb-0 lg:block">
          <Link
            href={ROUTES.home}
            className="inline-block text-primary-foreground"
          >
            <BrandLogo className="h-14" />
          </Link>
          <p className="mt-6 font-heading text-4xl leading-tight font-semibold text-primary-foreground">
            Run your digital menu like a premium brand.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-[#9d9486]">
            One dashboard for profile, categories, dishes, themes, and QR —
            built for restaurant owners who care how their menu looks.
          </p>
        </div>

        <div className="mx-auto w-full max-w-md flex-1 lg:mx-0">
          <div className="rounded-2xl border border-white/10 bg-muted p-6 shadow-[0_30px_80px_rgba(0,0,0,0.35)] sm:p-8">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
