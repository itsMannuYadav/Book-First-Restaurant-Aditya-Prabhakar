/**
 * Public origin used for canonical URLs, sitemaps and social previews.
 * The site also answers on older addresses, which printed QR codes still use;
 * this is the one search engines and Razorpay are told about.
 * NEXT_PUBLIC_SITE_URL overrides it.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.NODE_ENV === "production" ? "https://mymenu.myparaverse.company" : "http://localhost:3000")
).replace(/\/$/, "");
