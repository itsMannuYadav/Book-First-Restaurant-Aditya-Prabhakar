import { BRAND } from "@/constants/brand";
import { cn } from "@/lib/utils";

/*
 * The My Menu logo as inline SVG: a serving cloche with a wifi signal.
 * The cloche and "My" take the text colour, so it works on light and dark.
 * Geometry comes from the logo's source file (brand-icons/my-menu/_source/mark.cjs
 * in the ParaVerse website repo); don't hand-edit the paths.
 */
const LOGO_ORANGE = "#F26522";
/** Innermost wave first. */
const SIGNAL_WAVES = [
  "M462.5 322.5A70 70 0 0 1 561.5 322.5",
  "M424 284A125 125 0 0 1 600 284",
  "M385 245A180 180 0 0 1 639 245",
];
const LOGO_SIGNAL = SIGNAL_WAVES.join("");
const LOGO_LID =
  "M282 620A230 230 0 0 1 490 391.1A22 22 0 1 1 534 391.1A230 230 0 0 1 742 620ZM343.0 557.9A174 174 0 0 1 425.3 446.9A9 9 0 0 1 434.4 462.5A156 156 0 0 0 360.5 562.0A9 9 0 0 1 343.0 557.9Z";
const LOGO_PLATE = "M253 642H771A21 21 0 0 1 771 684H253A21 21 0 0 1 253 642Z";
const LOGO_CLOCHE = LOGO_LID + LOGO_PLATE;
const WORD_MY =
  "M284 757H305L325.5 807.4L345.8 757H366.8V830H348.9V785.9L332.5 830H318.2L301.8 786.1V830H284ZM370.9 772H390.8L404.1 808.1L417.5 772H436.8L400.4 857.5H381.2L394.5 828Z";
const WORD_MENU =
  "M461.2 757H482.2L502.7 807.4L523.1 757H544V830H526V786.2L509.7 830H495.4L479.1 786.2V830H461.2ZM608.8 805.3L569.3 805.3C568.4 810.1 573.1 816.3 579.4 816.3C585.5 816.3 586.6 814.0 589.5 810.7L607.9 810.7C604.8 822.8 594.1 830.9 579.8 830.9C564.1 830.9 551.2 819.8 551.2 800.8C551.2 781.8 564.1 771.3 579.8 771.3C598.8 771.3 609.4 783.1 609.4 800.8C609.4 802.6 609.1 803.5 608.8 805.3ZM569.4 795.4C570.0 788.1 575.7 785.8 580.4 785.8C584.5 785.8 591.5 787.7 590.9 795.4ZM674.4 830.0L656.7 830.0L656.7 800.0C656.7 790.0 651.9 786.4 645.7 786.4C639.4 786.4 634.5 790.0 634.5 800.0L634.5 830.0L616.7 830.0L616.7 772.0L634.5 772.0L634.5 778.4C641.2 774.0 643.1 771.4 651.9 771.4C667.5 771.4 674.4 782.6 674.4 796.1ZM684.3 772.0L702.1 772.0L702.1 803.6C702.1 812.0 707.2 815.7 713.3 815.7C719.4 815.7 724.4 812.0 724.4 803.6L724.4 772.0L742.2 772.0L742.2 830.0L724.4 830.0L724.4 823.2C718.0 827.2 716.2 830.5 706.8 830.5C692.0 830.5 684.3 819.6 684.3 805.1Z";

/**
 * Cloche and words side by side. Every few seconds the lid lifts and the
 * signal goes out (see motion.css).
 * Set the height with `className`, e.g. "h-9".
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="232 178 1768 512"
      role="img"
      aria-label={BRAND.name}
      className={cn("mm-logo block h-9 w-auto shrink-0 overflow-visible", className)}
    >
      {SIGNAL_WAVES.map((d, i) => (
        <path
          key={d}
          d={d}
          className={`mm-logo-signal mm-logo-signal-${i + 1}`}
          fill="none"
          stroke={LOGO_ORANGE}
          strokeWidth={28}
          strokeLinecap="round"
        />
      ))}
      <path className="mm-logo-lid" d={LOGO_LID} fill="currentColor" fillRule="evenodd" />
      <path d={LOGO_PLATE} fill="currentColor" />
      <g transform="translate(850 437.5) scale(2.5) translate(-284 -757)" fillRule="evenodd">
        <path d={WORD_MY} fill="currentColor" />
        <path d={WORD_MENU} fill={LOGO_ORANGE} />
      </g>
    </svg>
  );
}

/** The same logo as an SVG string, for images drawn outside the page. */
export function brandLogoSvg(color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="232 178 1768 512" width="1768" height="512"><path d="${LOGO_SIGNAL}" fill="none" stroke="${LOGO_ORANGE}" stroke-width="28" stroke-linecap="round"/><path d="${LOGO_CLOCHE}" fill="${color}" fill-rule="evenodd"/><g transform="translate(850 437.5) scale(2.5) translate(-284 -757)" fill-rule="evenodd"><path d="${WORD_MY}" fill="${color}"/><path d="${WORD_MENU}" fill="${LOGO_ORANGE}"/></g></svg>`;
}
