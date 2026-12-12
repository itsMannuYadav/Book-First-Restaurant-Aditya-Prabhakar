import type { MenuThemeId } from "@/types";

/** ~A6 portrait at 290 dpi — crisp when printed as a table tent or sticker. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 1700;

export type CardStyle = {
  label: string;
  background: string;
  text: string;
  muted: string;
  accent: string;
};

export const CARD_STYLES: Record<MenuThemeId, CardStyle> = {
  dark: {
    label: "Dark Luxury",
    background: "#0b0b0d",
    text: "#f4f4f6",
    muted: "rgba(244,244,246,0.62)",
    accent: "#e6c875",
  },
  rustic: {
    label: "Rustic",
    background: "#f5ede0",
    text: "#2c1a11",
    muted: "#6e5444",
    accent: "#a64b2a",
  },
  minimal: {
    label: "Minimal",
    background: "#ffffff",
    text: "#0f172a",
    muted: "#64748b",
    accent: "#2563eb",
  },
  savan: {
    label: "Savan",
    background: "#061e12",
    text: "#f0fdf4",
    muted: "rgba(240,253,244,0.65)",
    accent: "#4ade80",
  },
};

export interface TableCardInput {
  qr: HTMLCanvasElement;
  style: CardStyle;
  restaurantName: string;
  tableLabel?: string;
  logoUrl?: string;
  brandName: string;
  serifFont: string;
  sansFont: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("logo failed to load"));
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Shrink-to-fit, then wrap onto at most two lines. */
function fitTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  maxWidth: number,
): { lines: string[]; size: number } {
  for (let size = 96; size >= 56; size -= 4) {
    ctx.font = font(size);
    if (ctx.measureText(text).width <= maxWidth) return { lines: [text], size };
  }
  const size = 64;
  ctx.font = font(size);
  const words = text.split(/\s+/);
  const lines: string[] = [""];
  for (const word of words) {
    const current = lines[lines.length - 1]!;
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) {
      lines[lines.length - 1] = next;
    } else if (lines.length < 2) {
      lines.push(word);
    } else {
      lines[1] = `${lines[1]} ${word}`;
    }
  }
  // Ellipsize an overlong second line.
  while (lines[1] && ctx.measureText(lines[1]).width > maxWidth) {
    lines[1] = `${lines[1].slice(0, -2).trimEnd()}…`;
  }
  return { lines, size };
}

async function draw(
  input: TableCardInput,
  withLogo: boolean,
): Promise<HTMLCanvasElement> {
  const { style } = input;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const cx = CARD_WIDTH / 2;
  const serif = (size: number) => `700 ${size}px ${input.serifFont}`;
  const sans = (weight: number, size: number) =>
    `${weight} ${size}px ${input.sansFont}`;

  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Inset frame
  ctx.strokeStyle = style.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 4;
  roundRect(ctx, 48, 48, CARD_WIDTH - 96, CARD_HEIGHT - 96, 36);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  let y = 150;
  if (withLogo && input.logoUrl) {
    const logo = await loadImage(input.logoUrl);
    const size = 130;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, cx - size / 2, y, size, size);
    ctx.restore();
    y += size + 70;
  } else {
    y += 50;
  }

  const title = fitTitle(ctx, input.restaurantName, serif, CARD_WIDTH - 220);
  ctx.fillStyle = style.text;
  ctx.font = serif(title.size);
  for (const line of title.lines) {
    y += title.size;
    ctx.fillText(line, cx, y);
    y += 12;
  }

  ctx.fillStyle = style.accent;
  ctx.font = sans(600, 34);
  ctx.letterSpacing = "6px";
  ctx.fillText("SCAN FOR MENU", cx, y + 58);
  ctx.letterSpacing = "0px";

  // QR plate — always dark-on-white so every phone camera reads it.
  const plate = 640;
  const plateY = 560;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, cx - plate / 2, plateY, plate, plate, 40);
  ctx.fill();
  const qrSize = plate - 90;
  // Downscaling: high-quality smoothing keeps every module the same width
  // (nearest-neighbour would make some modules a pixel wider than others).
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(input.qr, cx - qrSize / 2, plateY + 45, qrSize, qrSize);

  let footerY = plateY + plate + 120;
  if (input.tableLabel) {
    ctx.fillStyle = style.text;
    ctx.font = serif(84);
    ctx.fillText(input.tableLabel, cx, footerY);
    footerY += 80;
  } else {
    footerY += 10;
  }

  ctx.fillStyle = style.muted;
  ctx.font = sans(500, 34);
  ctx.fillText("Point your phone camera · No app needed", cx, footerY);

  ctx.font = sans(500, 24);
  ctx.globalAlpha = 0.8;
  ctx.fillText(`Powered by ${input.brandName}`, cx, CARD_HEIGHT - 92);
  ctx.globalAlpha = 1;

  return canvas;
}

/**
 * Render a table card to a PNG data URL. If the logo can't be drawn (missing
 * CORS headers taint the canvas) the card is redrawn without it.
 */
export async function renderTableCard(
  input: TableCardInput,
): Promise<{ dataUrl: string; logoDropped: boolean }> {
  if (input.logoUrl) {
    try {
      const canvas = await draw(input, true);
      return { dataUrl: canvas.toDataURL("image/png"), logoDropped: false };
    } catch {
      // fall through to the logo-less card
    }
  }
  const canvas = await draw(input, false);
  return {
    dataUrl: canvas.toDataURL("image/png"),
    logoDropped: Boolean(input.logoUrl),
  };
}
