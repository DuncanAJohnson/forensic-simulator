import type { RidgeImage } from "./minutiae.ts";
import type { Point } from "./types.ts";

/**
 * The ridge count between a core and a delta: how many ridges a straight line
 * from one to the other crosses, not counting a ridge the core or the delta
 * itself sits on (see GLOSSARY.md).
 */
export function countRidges(image: RidgeImage, from: Point, to: Point): number {
  const { width, height, isRidge } = image;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(length * 4));

  // Walk the line in small steps, noting each stretch of ridge it passes over.
  const stretches: { start: number; end: number }[] = [];
  let inRidge = false;
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(from.x + ((to.x - from.x) * s) / steps);
    const y = Math.round(from.y + ((to.y - from.y) * s) / steps);
    const ridge = x >= 0 && y >= 0 && x < width && y < height && isRidge[y * width + x] === 1;
    if (ridge && !inRidge) stretches.push({ start: s, end: s });
    if (ridge) stretches[stretches.length - 1].end = s;
    inRidge = ridge;
  }

  // Leave out the ridge under the core and the ridge under the delta.
  const crossed = stretches.filter((stretch) => stretch.start !== 0 && stretch.end !== steps);
  return crossed.length;
}
