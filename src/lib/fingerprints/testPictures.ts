import type { RidgeImage } from "./minutiae.ts";

/**
 * Hand-drawn ridge pictures for tests. Ridges are drawn as thick lines, the
 * way they look on a print: about 3 pixels wide, 8 pixels apart.
 */
export function picture(width: number, height: number) {
  const isRidge = new Uint8Array(width * height);
  const image: RidgeImage = { width, height, isRidge };

  function paint(cx: number, cy: number, radius: number) {
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) isRidge[y * width + x] = 1;
      }
    }
  }

  const tools = {
    image,
    /** A ridge along straight segments through the given points. */
    ridge(...points: [number, number][]) {
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
        for (let s = 0; s <= steps; s++) paint(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, 1.5);
      }
      return tools;
    },
    /** A ridge running the full width of the picture at height y. */
    across(y: number) {
      return tools.ridge([-2, y], [width + 1, y]);
    },
    dot(x: number, y: number) {
      paint(x, y, 1.8);
      return tools;
    },
  };
  return tools;
}
