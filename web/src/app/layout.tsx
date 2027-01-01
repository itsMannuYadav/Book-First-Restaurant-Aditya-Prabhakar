import { PressEffects } from "@/components/shared/press-effects";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { BRAND } from "@/constants/brand";
import { SITE_URL } from "@/constants/site";
import { AppProviders } from "@/components/providers/app-providers";
import "./globals.css";

/*
 * Fonts are self-hosted (Latin variable fonts from Google Fonts, OFL) rather
 * than loaded with next/font/google: its build-time download breaks under
 * Turbopack's build cache, which Vercel turns on ("Can't resolve
 * '@vercel/turbopack-next/internal/font/google/font'"). Local files also mean
 * builds never depend on reaching Google.
 */
const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  variable: "--font-sans",
  display: "swap",
});

const playfair = localFont({
  src: [
    { path: "./fonts/playfair-display-latin.woff2", weight: "400 900", style: "normal" },
    { path: "./fonts/playfair-display-italic-latin.woff2", weight: "400 900", style: "italic" },
  ],
  variable: "--font-serif-display",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const cormorant = localFont({
  src: "./fonts/cormorant-garamond-latin.woff2",
  weight: "300 700",
  variable: "--font-cormorant",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const outfit = localFont({
  src: "./fonts/outfit-latin.woff2",
  weight: "100 900",
  variable: "--font-outfit",
  display: "swap",
});

/*
 * Only what every page shares. Titles and canonical links belong to each page:
 * a canonical set here once told Google that sign-up was a copy of the home page.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  // Prove the site is ours to Google Search Console and Bing Webmaster Tools. Removing either one un-verifies it.
  verification: {
    google: "jHXOVIupcZvIVnSRj1KpzVW1PT8WiMm8Z7mYaeZGTig",
    other: { "msvalidate.01": "20634E8A00C1528D2296978FA95FC365" },
  },
};

export const viewport: Viewport = {
  themeColor: "#11100e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${playfair.variable} ${cormorant.variable} ${outfit.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className="flex min-h-full flex-col font-sans">
        <AppProviders>{children}</AppProviders>
        <PressEffects />
      </body>
    </html>
  );
}
