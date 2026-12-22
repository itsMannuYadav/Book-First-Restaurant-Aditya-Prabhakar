import { MAX_SCAN_BYTES } from "@/lib/menu/scan";

export type ScanPage = { mediaType: "image/jpeg" | "application/pdf"; data: string };

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("That file couldn’t be read."));
    reader.readAsDataURL(blob);
  });
}

/** Shrinks a phone photo while keeping small print readable; PDFs go as they are. */
export async function prepareScanFile(file: File): Promise<ScanPage> {
  if (file.type === "application/pdf") {
    if (file.size > MAX_SCAN_BYTES) throw new Error("That PDF is over 3 MB. Take photos of the pages instead.");
    return { mediaType: "application/pdf", data: await toBase64(file) };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This photo type isn’t supported. Take a new photo or use a JPG.");
  }
  try {
    for (const [edge, quality] of [[2400, 0.85], [1900, 0.8], [1500, 0.75]] as const) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= MAX_SCAN_BYTES) return { mediaType: "image/jpeg", data: await toBase64(blob) };
    }
  } finally {
    bitmap.close();
  }
  throw new Error("That file is too big. Try a smaller one.");
}
