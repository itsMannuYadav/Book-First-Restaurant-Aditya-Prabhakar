import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import type { Line } from "@/features/printing/lib/lines";
import { printJob, toDots } from "@/features/printing/lib/escpos";

/** Dots across the paper: every common printer has 8 to a millimetre. */
const DOTS = { "80": 576, "58": 384 } as const;
export type PaperWidth = keyof typeof DOTS;

const PX = { small: 20, normal: 24, big: 32, huge: 44 } as const;
/** The device's own letters: they include every Indian script. */
const FONT = `Roboto, "Segoe UI", "Noto Sans", system-ui, sans-serif`;

/** Breaks text at spaces to fit, and inside a word only when it is wider than the paper. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // Whole letters, so an Indian vowel sign never leaves its consonant.
    for (const { segment } of new Intl.Segmenter().segment(word)) {
      if (line && measure(line + segment) > width) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}

/** The QR as a drawable shape, from the same component the screen uses. */
function qrShape(value: string): { path: Path2D; cells: number } | null {
  const holder = document.createElement("div");
  const root = createRoot(holder);
  flushSync(() => root.render(createElement(QRCodeSVG, { value, marginSize: 1 })));
  const cells = holder.querySelector("svg")?.viewBox.baseVal.width;
  const d = [...holder.querySelectorAll("path")].at(-1)?.getAttribute("d");
  root.unmount();
  return cells && d ? { path: new Path2D(d), cells } : null;
}

export function drawSlip(lines: Line[], paper: PaperWidth): HTMLCanvasElement {
  const width = DOTS[paper];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No canvas");
  const steps: Array<() => void> = [];
  let y = 0;

  const font = (px: number, bold = false) => `${bold ? 700 : 500} ${px}px ${FONT}`;
  const measure = (f: string) => (s: string) => {
    ctx.font = f;
    return ctx.measureText(s).width;
  };
  const put = (text: string, x: number, top: number, px: number, f: string, align: CanvasTextAlign = "left") =>
    steps.push(() => {
      ctx.font = f;
      ctx.textAlign = align;
      ctx.fillText(text, x, top + px);
    });
  const height = (px: number) => Math.round(px * 1.3);

  for (const line of lines) {
    if ("rule" in line) {
      const top = y + 8;
      const dash = line.rule === "dashed" ? 8 : width;
      steps.push(() => {
        for (let x = 0; x < width; x += dash * 2) ctx.fillRect(x, top, dash, 2);
      });
      y += 18;
    } else if ("qr" in line) {
      const shape = qrShape(line.qr);
      if (!shape) continue;
      // Whole dots per cell, or a phone can't read it.
      const cell = Math.max(3, Math.floor((width * line.share) / shape.cells));
      const side = cell * shape.cells;
      const top = y + 6;
      steps.push(() => {
        ctx.save();
        ctx.translate(Math.floor((width - side) / 2), top);
        ctx.scale(cell, cell);
        ctx.fill(shape.path);
        ctx.restore();
      });
      y += side + 12;
    } else if ("count" in line) {
      const big = font(PX.big, true);
      const indent = Math.max(64, Math.ceil(measure(big)(line.count)) + 12);
      put(line.count, 0, y + 4, PX.big, big);
      y += 4;
      for (const part of wrap(line.text, width - indent, measure(font(28, true)))) {
        put(part, indent, y + 2, 28, font(28, true));
        y += height(28);
      }
      for (const part of line.detail ? wrap(line.detail, width - indent, measure(font(PX.normal))) : []) {
        put(part, indent, y, PX.normal, font(PX.normal));
        y += height(PX.normal);
      }
      y += 8;
    } else if ("right" in line) {
      const px = PX[line.size ?? "normal"];
      const f = font(px, line.bold);
      const room = width - (line.right ? measure(f)(line.right) + 16 : 0);
      const parts = wrap(line.left, room, measure(f));
      put(line.right, width, y, px, f, "right");
      for (const part of parts) {
        put(part, 0, y, px, f);
        y += height(px);
      }
    } else {
      const px = PX[line.size ?? "normal"];
      const f = font(px, line.bold);
      const edge = line.boxed ? 12 : 0;
      const top = y;
      y += edge;
      for (const part of wrap(line.text, width - edge * 2, measure(f))) {
        put(part, line.align === "center" ? width / 2 : edge, y, px, f, line.align ?? "left");
        y += height(px);
      }
      if (line.boxed) {
        y += edge;
        const tall = y - top;
        steps.push(() => {
          ctx.lineWidth = 2;
          ctx.strokeRect(1, top + 1, width - 2, tall - 2);
        });
        y += 8;
      }
    }
  }

  // Sizing a canvas also clears it, so all drawing waits until the height is known.
  canvas.width = width;
  canvas.height = Math.max(8, y);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = ctx.strokeStyle = "#000";
  for (const step of steps) step();
  return canvas;
}

export function slipJob(lines: Line[], paper: PaperWidth): Uint8Array {
  const canvas = drawSlip(lines, paper);
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  return printJob(toDots(data, canvas.width), canvas.width);
}
