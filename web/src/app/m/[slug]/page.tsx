import type { Metadata } from "next";
import { BRAND } from "@/constants/brand";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { PublicMenuLoader } from "@/features/menu-public/components/public-menu-loader";
import { firstMenu } from "@/lib/supabase/public-menu-server";
import { getPublicMenuMeta } from "@/lib/supabase/public-menu-meta";

type PageProps = {
  params: Promise<{ slug: string }>;
};

const DEMO_SLUG = DEMO_MENU_SLUG;

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;

  if (slug === DEMO_SLUG) {
    return {
      title: "Sample menu",
      description: `See what a ${BRAND.name} QR menu looks like for your guests.`,
      alternates: { canonical: ROUTES.publicMenu(slug) },
    };
  }

  const meta = await getPublicMenuMeta(slug);
  if (!meta) {
    return { title: "Menu", robots: { index: false } };
  }

  const description =
    [meta.tagline, meta.address].filter(Boolean).join(" · ") ||
    `View the menu of ${meta.name}.`;
  const image = meta.coverUrl || meta.logoUrl;

  return {
    title: `${meta.name} — Menu`,
    description,
    alternates: { canonical: ROUTES.publicMenu(slug) },
    openGraph: {
      title: `${meta.name} — Menu`,
      description,
      url: ROUTES.publicMenu(slug),
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export default async function PublicMenuPage({ params }: PageProps) {
  const { slug } = await params;
  const first = slug === DEMO_SLUG ? null : await firstMenu(slug);
  return <PublicMenuLoader key={slug} slug={slug} first={first} />;
}
