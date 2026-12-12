import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  Inter,
  Outfit,
  Playfair_Display,
} from "next/font/google";
import { BRAND } from "@/constants/brand";
import { SITE_URL } from "@/constants/site";
import { AppProviders } from "@/components/providers/app-providers";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-serif-display",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  style: ["normal", "italic"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const SITE_TITLE = `${BRAND.name} — QR digital menus for restaurants & cafés`;
const SITE_DESCRIPTION =
  "Create a beautiful QR code menu for your restaurant in minutes. Update prices instantly, show veg/non-veg filters, take table orders and raise GST bills — no app needed for guests.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s · ${BRAND.name}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: BRAND.name,
  keywords: [
    "QR code menu",
    "digital menu",
    "restaurant menu QR",
    "contactless menu",
    "online menu for restaurant",
    "table ordering",
    "multilingual restaurant menu",
    "Hindi digital menu",
    "WhatsApp restaurant menu",
    "restaurant billing software",
    "GST billing",
  ],
  openGraph: {
    type: "website",
    siteName: BRAND.name,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  alternates: { canonical: "/" },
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
      </body>
    </html>
  );
}
