import type { Random } from "./random.ts";

/**
 * Smooth random noise (value noise): gentle hills and dips rather than speckle.
 * Used for uneven ink, the wobbly edge of a print and slight warping of ridges.
 * Returns a function giving a value between -1 and 1 at any point.
 */
export function smoothNoise(random: Random, cellSize: number): (x: number, y: number) => number {
  const size = 64;
  const grid = Float32Array.from({ length: size * size }, () => random() * 2 - 1);
  const at = (gx: number, gy: number) => grid[(((gy % size) + size) % size) * size + (((gx % size) + size) % size)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / cellSize;
    const fy = y / cellSize;
    const gx = Math.floor(fx);
    const gy = Math.floor(fy);
    const tx = ease(fx - gx);
    const ty = ease(fy - gy);
    const top = at(gx, gy) * (1 - tx) + at(gx + 1, gy) * tx;
    const bottom = at(gx, gy + 1) * (1 - tx) + at(gx + 1, gy + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}
