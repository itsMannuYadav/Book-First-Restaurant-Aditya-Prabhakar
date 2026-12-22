import Link from "next/link";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { Star } from "lucide-react";
import type { Translate } from "@/lib/i18n/ui-strings";
import { sendMenuEvent } from "@/features/menu-public/lib/menu-events";

/**
 * Bottom of every guest menu. Real restaurants get a quiet "Powered by"
 * credit; the sample menu gets a clear prompt for owners who came from an ad.
 */
interface MenuFooterProps {
  isDemo: boolean;
  t: Translate;
  /** Real menus with a Google review link get a quiet invitation. */
  review?: { url: string; restaurantId: string };
  /** The menu shows photos from our library, not only the restaurant's own. */
  libraryPhotos?: boolean;
}

export function MenuFooter({ isDemo, t, review, libraryPhotos }: MenuFooterProps) {
  if (isDemo) {
    return (
      <aside className="mx-auto mt-14 max-w-[900px] px-5">
        <div className="rounded-3xl border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] px-6 py-8 text-center">
          <p className="text-xs font-semibold tracking-[0.18em] text-[var(--menu-accent)] uppercase">
            Own a restaurant?
          </p>
          <p className="mt-2 font-[family-name:var(--font-serif-display)] text-2xl font-bold">
            Get a menu like this for your tables
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--menu-muted)]">
            Build it free with {BRAND.name}. Your logo, your dishes, your
            theme — and one QR code that never needs reprinting.
          </p>
          <Link
            href={ROUTES.signup}
            className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-[image:var(--menu-pill-active)] px-6 text-sm font-semibold text-[var(--menu-pill-active-text)] shadow-md transition-transform hover:-translate-y-0.5"
          >
            Create your menu free
          </Link>
        </div>
      </aside>
    );
  }

  return (
    <footer className="mx-auto mt-14 max-w-[900px] px-5 text-center text-xs text-[var(--menu-muted)]">
      {review ? (
        <a
          href={review.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => sendMenuEvent(review.restaurantId, "review")}
          className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-[var(--menu-border-muted)] px-4 py-2 text-sm font-medium text-[var(--menu-text)] transition-colors hover:border-[var(--menu-accent)]"
        >
          <Star
            className="size-4 fill-[var(--menu-accent)] text-[var(--menu-accent)]"
            aria-hidden
          />
          {t("reviewFooter")}
        </a>
      ) : null}
      {libraryPhotos ? (
        <p className="mb-3">
          {t("photoNote")}{" "}
          <Link href={ROUTES.photoCredits} className="underline underline-offset-2 hover:text-[var(--menu-text)]">
            {t("photoCredits")}
          </Link>
        </p>
      ) : null}
      <p>
        <Link
          href={ROUTES.home}
          className="transition-colors hover:text-[var(--menu-text)]"
        >
          {t("poweredBy", { brand: BRAND.name })}
        </Link>
      </p>
    </footer>
  );
}
