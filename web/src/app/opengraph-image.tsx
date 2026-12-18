import { ImageResponse } from "next/og";
import { BRAND } from "@/constants/brand";
import { brandLogoSvg } from "@/components/shared/brand-logo";

export const alt = `${BRAND.name} — ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const LOGO = `data:image/svg+xml,${encodeURIComponent(brandLogoSvg("#f4efe6"))}`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background:
            "radial-gradient(ellipse at 85% 20%, rgba(212,175,55,0.35), transparent 55%), linear-gradient(160deg, #0d0c0b 0%, #171511 50%, #10100e 100%)",
          color: "#f4efe6",
          fontFamily: "serif",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO} width={428} height={124} alt="" />
        <div
          style={{
            marginTop: 28,
            fontSize: 76,
            lineHeight: 1.05,
            fontWeight: 700,
            maxWidth: 900,
          }}
        >
          A menu guests love to open.
        </div>
        <div style={{ marginTop: 28, fontSize: 32, color: "#b8af9f" }}>
          QR menus · Table orders · GST billing
        </div>
      </div>
    ),
    size,
  );
}
