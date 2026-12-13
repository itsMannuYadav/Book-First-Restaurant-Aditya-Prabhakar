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
  /** Short line under the name, e.g. "North Indian · Tandoor". */
  tagline?: string;
  /** Guests can order from the table, not just browse. */
  ordering?: boolean;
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

/** Shrink one line of text until it fits, down to a floor; then ellipsize. */
function fitLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  maxWidth: number,
  from: number,
  to: number,
): { text: string; size: number } {
  for (let size = from; size >= to; size -= 2) {
    ctx.font = font(size);
    if (ctx.measureText(text).width <= maxWidth) return { text, size };
  }
  ctx.font = font(to);
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return { text: `${out.trimEnd()}…`, size: to };
}

/** A filled pill centred on (cx, cy) holding one line of text. */
function pill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  font: string,
  opts: { fill: string; color: string; stroke?: string; padX: number; height: number; spacing?: string },
) {
  ctx.font = font;
  ctx.letterSpacing = opts.spacing ?? "0px";
  const w = ctx.measureText(text).width + opts.padX * 2;
  roundRect(ctx, cx - w / 2, cy - opts.height / 2, w, opts.height, opts.height / 2);
  ctx.fillStyle = opts.fill;
  ctx.fill();
  if (opts.stroke) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.fillStyle = opts.color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 2);
  ctx.textBaseline = "alphabetic";
  ctx.letterSpacing = "0px";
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
  const logo = withLogo && input.logoUrl ? await loadImage(input.logoUrl) : null;

  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Double inset frame: a firm outer line and a faint inner one.
  ctx.strokeStyle = style.accent;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 4;
  roundRect(ctx, 48, 48, CARD_WIDTH - 96, CARD_HEIGHT - 96, 36);
  ctx.stroke();
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 2;
  roundRect(ctx, 66, 66, CARD_WIDTH - 132, CARD_HEIGHT - 132, 26);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // ── Measure everything first, so the block can be centred vertically. ──
  const LOGO = 168;
  const title = fitTitle(ctx, input.restaurantName, serif, CARD_WIDTH - 240);
  const tagline = input.tagline?.trim()
    ? fitLine(ctx, input.tagline.trim(), (n) => sans(500, n), CARD_WIDTH - 280, 38, 28)
    : null;
  const instruction = input.ordering
    ? "Scan  ·  Choose  ·  Order  ·  No app needed"
    : "Point your phone camera  ·  No app needed";

  const logoBlock = logo ? LOGO + 56 : 0;
  const titleBlock = title.lines.length * (title.size + 10);
  const taglineBlock = tagline ? tagline.size + 22 : 0;
  const dividerBlock = 96;
  const tableBlock = input.tableLabel ? 52 : 0;
  const instructionBlock = 64 + 40;
  const top = 110;
  const bottom = CARD_HEIGHT - 150; // keep clear of the footer
  // The badges sit on the plate's edges; the plate grows by their overlap so
  // they never cut into the QR's quiet zone (cameras need that white border).
  const CTA_H = 66;
  const tableFont = input.tableLabel
    ? fitLine(ctx, input.tableLabel, serif, 600, 56, 36)
    : null;
  const TABLE_H = tableFont ? tableFont.size + 46 : 0;
  const PAD = 55;
  const padTop = PAD + CTA_H / 2;
  const padBottom = PAD + TABLE_H / 2;
  const fixed = logoBlock + titleBlock + taglineBlock + dividerBlock + tableBlock + instructionBlock;
  const plate = Math.max(560, Math.min(720, bottom - top - fixed - 40 - (padTop + padBottom - 2 * PAD)));
  const qrSize = plate - 2 * PAD;
  const plateH = qrSize + padTop + padBottom;
  let y = top + Math.max(0, (bottom - top - fixed - plateH) / 2);

  // ── Logo with an accent ring ──
  if (logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, y + LOGO / 2, LOGO / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, cx - LOGO / 2, y, LOGO, LOGO);
    ctx.restore();
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(cx, y + LOGO / 2, LOGO / 2 + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    y += logoBlock;
  }

  // ── Name and tagline ──
  ctx.fillStyle = style.text;
  ctx.font = serif(title.size);
  for (const line of title.lines) {
    y += title.size;
    ctx.fillText(line, cx, y);
    y += 10;
  }
  if (tagline) {
    y += 22 + tagline.size * 0.8;
    ctx.fillStyle = style.muted;
    ctx.font = sans(500, tagline.size);
    ctx.fillText(tagline.text, cx, y);
    y += tagline.size * 0.2;
  }

  // ── Divider: two short rules either side of a diamond ──
  y += dividerBlock / 2;
  ctx.strokeStyle = style.accent;
  ctx.fillStyle = style.accent;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.8;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 26, y);
    ctx.lineTo(cx + dir * 120, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx, y - 11);
  ctx.lineTo(cx + 11, y);
  ctx.lineTo(cx, y + 11);
  ctx.lineTo(cx - 11, y);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  y += dividerBlock / 2;

  // ── QR plate — always dark-on-white so every phone camera reads it ──
  const plateY = y + 20;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, cx - plate / 2, plateY, plate, plateH, 44);
  ctx.fill();
  // Downscaling: high-quality smoothing keeps every module the same width
  // (nearest-neighbour would make some modules a pixel wider than others).
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(input.qr, cx - qrSize / 2, plateY + padTop, qrSize, qrSize);

  // Call to action sits on the plate's top edge (inside the quiet zone's margin).
  pill(ctx, cx, plateY, input.ordering ? "SCAN TO ORDER" : "SCAN FOR MENU", sans(700, 32), {
    fill: style.accent,
    color: style.background,
    padX: 40,
    height: CTA_H,
    spacing: "5px",
  });

  y = plateY + plateH;
  if (tableFont) {
    pill(ctx, cx, y, tableFont.text, serif(tableFont.size), {
      fill: style.background,
      color: style.text,
      stroke: style.accent,
      padX: 48,
      height: TABLE_H,
    });
    y += tableBlock;
  }

  ctx.fillStyle = style.muted;
  ctx.font = sans(500, 34);
  ctx.fillText(instruction, cx, y + 64);

  ctx.font = sans(500, 24);
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = style.muted;
  ctx.fillText(`Powered by ${input.brandName}`, cx, CARD_HEIGHT - 96);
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
