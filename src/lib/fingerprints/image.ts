import { renderClassic } from "./render.ts";
import type { Print } from "./types.ts";

/** How much larger than the print's own grid a downloaded image is: 1280 × 1600 pixels. */
export const DOWNLOAD_SCALE = 4;

/** Draws a print onto a canvas at the given scale. Browser only. */
export function drawClassic(canvas: HTMLCanvasElement, print: Print, scale: number) {
  const pixels = renderClassic(print, scale);
  canvas.width = Math.round(print.width * scale);
  canvas.height = Math.round(print.height * scale);
  canvas.getContext("2d")!.putImageData(new ImageData(pixels, canvas.width, canvas.height), 0, 0);
}

/** Saves a print as a PNG file through the browser's download. */
export async function downloadClassic(print: Print, fileName: string) {
  const canvas = document.createElement("canvas");
  drawClassic(canvas, print, DOWNLOAD_SCALE);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The browser could not make the image.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
