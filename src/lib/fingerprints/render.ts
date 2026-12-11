import type { Print } from "./types.ts";

/**
 * Draws a print as an inked impression: black ridges on white paper.
 *
 * Returns RGBA pixels (4 bytes each, row by row) at `scale` times the print's
 * own size, smoothing between print pixels so the image stays sharp when it is
 * printed large.
 */
export function renderClassic(print: Print, scale: number): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, ridges, ink } = print;
  const outWidth = Math.round(width * scale);
  const outHeight = Math.round(height * scale);
  const pixels = new Uint8ClampedArray(outWidth * outHeight * 4);

  const sample = (field: Float32Array, fx: number, fy: number) => {
    const x0 = Math.max(0, Math.min(width - 2, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(height - 2, Math.floor(fy)));
    const tx = Math.min(1, Math.max(0, fx - x0));
    const ty = Math.min(1, Math.max(0, fy - y0));
    const i = y0 * width + x0;
    const top = field[i] * (1 - tx) + field[i + 1] * tx;
    const bottom = field[i + width] * (1 - tx) + field[i + width + 1] * tx;
    return top * (1 - ty) + bottom * ty;
  };

  // How sharp the ridge edges are: higher is crisper. Scaled with the image so
  // the edge stays about one output pixel wide.
  const sharpness = 3 * Math.max(1, scale);
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const fx = (x + 0.5) / scale - 0.5;
      const fy = (y + 0.5) / scale - 0.5;
      const ridge = Math.min(1, Math.max(0, 0.5 + sample(ridges, fx, fy) * sharpness));
      const darkness = ridge * sample(ink, fx, fy);
      const value = 255 - darkness * 240;
      const o = (y * outWidth + x) * 4;
      pixels[o] = value;
      pixels[o + 1] = value;
      pixels[o + 2] = value;
      pixels[o + 3] = 255;
    }
  }
  return pixels;
}
