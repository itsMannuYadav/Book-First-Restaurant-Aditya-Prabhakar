/**
 * ESC/POS, the language nearly every receipt printer speaks. Slips go as a
 * picture: printers' own letters have no ₹ and no Indian scripts.
 */
const ROWS_AT_ONCE = 128;

/** Black where a pixel (RGBA, white behind) is dark enough; eight dots to a byte. */
export function toDots(pixels: Uint8ClampedArray, width: number): Uint8Array {
  const perRow = Math.ceil(width / 8);
  const height = pixels.length / 4 / width;
  const dots = new Uint8Array(perRow * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // Thin strokes are grey at the edges; keeping them makes small letters readable.
      if (pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11 < 150) dots[y * perRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return dots;
}

/** Printer reset, the picture in strips (small printers can't hold it whole), paper feed and cut. */
export function printJob(dots: Uint8Array, width: number): Uint8Array {
  const perRow = Math.ceil(width / 8);
  const height = dots.length / perRow;
  const parts: Array<ArrayLike<number>> = [[0x1b, 0x40]];
  for (let y = 0; y < height; y += ROWS_AT_ONCE) {
    const rows = Math.min(ROWS_AT_ONCE, height - y);
    parts.push([0x1d, 0x76, 0x30, 0, perRow & 255, perRow >> 8, rows & 255, rows >> 8], dots.subarray(y * perRow, (y + rows) * perRow));
  }
  // Printers without a cutter ignore the last command.
  parts.push([0x1b, 0x64, 4], [0x1d, 0x56, 66, 0]);
  const job = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    job.set(part, at);
    at += part.length;
  }
  return job;
}

/** "Tell me your paper state": answered only once everything before it is done. */
export const ASK_IF_DONE = new Uint8Array([0x1d, 0x72, 1]);
