import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

function supabaseHosts(): string {
  try {
    const { origin, host } = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    return `${origin} wss://${host}`;
  } catch {
    // Env not set at build time: any Supabase project.
    return "https://*.supabase.co wss://*.supabase.co";
  }
}

/**
 * Pages are prerendered, so scripts can't carry a per-request nonce; the
 * policy still stops other sites' scripts, frames, plugins and form posts.
 * Razorpay's payment window is the one exception.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' data: blob: ${supabaseHosts()} https://api.razorpay.com https://lumberjack.razorpay.com${isDev ? " ws: http://localhost:*" : ""}`,
  "frame-src https://api.razorpay.com https://checkout.razorpay.com https://www.youtube-nocookie.com https://www.instagram.com blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  // Inside apps like Instagram, Razorpay opens by posting a form from our page.
  "form-action 'self' https://api.razorpay.com",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The team's old bookmark: new restaurants no longer wait for approval.
  async redirects() {
    return [{ source: "/admin/approvals", destination: "/admin/owners", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Ordering needs location; menu scan opens the phone's own camera app.
          { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(self \"https://api.razorpay.com\" \"https://checkout.razorpay.com\")" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
      {
        source: "/dishes/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=31536000" }],
      },
    ];
  },
};

export default nextConfig;
