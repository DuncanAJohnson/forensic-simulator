import type { Random } from "./random.ts";

/**
 * Grows a field of parallel ridges that follow a given direction at every
 * point, the way real friction ridges do.
 *
 * It starts from random speckle and repeatedly filters it with a Gabor filter
 * (a small striped blur) turned to the local ridge direction. Each pass
 * strengthens stripes that run the right way and cancels the rest, so after a
 * dozen passes the speckle has become ridges. Where ridges are forced to spread
 * apart or squeeze together, some end and others split, which is exactly where
 * minutiae come from on a real finger.
 */

export interface RidgeField {
  width: number;
  height: number;
  /** One value per pixel, row by row: above 0 is ridge, below 0 is furrow. */
  values: Float32Array;
}

export interface GrowOptions {
  width: number;
  height: number;
  /** The ridge direction at a point, in radians (0 = left to right). */
  direction: (x: number, y: number) => number;
  /** Distance from one ridge to the next, in pixels. */
  period: number;
  random: Random;
  passes?: number;
}

const ANGLE_STEPS = 48;

/**
 * One filter per direction. Every filter has the same round footprint, so they
 * share one list of pixel offsets, and their weights sit end to end in one
 * array: filter `a` uses weights[a * taps] to weights[a * taps + taps - 1].
 */
interface Filters {
  offsets: Int32Array;
  weights: Float32Array;
  taps: number;
  radius: number;
}

function makeFilters(period: number, stride: number): Filters {
  const sigma = period * 0.42;
  const radius = Math.ceil(sigma * 2.2);
  const footprint: { dx: number; dy: number; envelope: number }[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const envelope = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
      if (envelope >= 0.06) footprint.push({ dx, dy, envelope });
    }
  }
  const taps = footprint.length;
  const totalEnvelope = footprint.reduce((sum, t) => sum + t.envelope, 0);
  const weights = new Float32Array(ANGLE_STEPS * taps);
  for (let step = 0; step < ANGLE_STEPS; step++) {
    const angle = (step / ANGLE_STEPS) * Math.PI;
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const raw = footprint.map(
      ({ dx, dy, envelope }) => envelope * Math.cos((2 * Math.PI * (dx * nx + dy * ny)) / period),
    );
    // Remove any overall brightness, so the filter only responds to stripes.
    const mean = raw.reduce((sum, w) => sum + w, 0) / taps;
    raw.forEach((w, k) => (weights[step * taps + k] = (w - mean) / totalEnvelope));
  }
  return {
    offsets: Int32Array.from(footprint, ({ dx, dy }) => dy * stride + dx),
    weights,
    taps,
    radius,
  };
}

export function growRidges(options: GrowOptions): RidgeField {
  const { width, height, period, random, passes = 8 } = options;
  // Work on a copy with a border, mirrored from the inside each pass, so the
  // filter never has to check whether it has run off the edge.
  const borderRadius = Math.ceil(period * 0.42 * 2.2);
  const stride = width + 2 * borderRadius;
  const { offsets, weights, taps, radius } = makeFilters(period, stride);
  const paddedHeight = height + 2 * radius;
  const at = (x: number, y: number) => (y + radius) * stride + x + radius;

  // Where each pixel's filter starts in `weights`, worked out once.
  const filterStart = new Int32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let angle = options.direction(x, y) % Math.PI;
      if (angle < 0) angle += Math.PI;
      filterStart[y * width + x] = (Math.round((angle / Math.PI) * ANGLE_STEPS) % ANGLE_STEPS) * taps;
    }
  }

  const current = new Float32Array(stride * paddedHeight);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) current[at(x, y)] = random() < 0.08 ? random() * 2 - 1 : 0;
  }
  const next = new Float32Array(width * height);

  const mirrorBorder = () => {
    for (let y = -radius; y < height + radius; y++) {
      const sy = y < 0 ? -y : y >= height ? 2 * height - y - 2 : y;
      for (let x = -radius; x < width + radius; x++) {
        if (y >= 0 && y < height && x >= 0 && x < width) {
          x = width - 1;
          continue;
        }
        const sx = x < 0 ? -x : x >= width ? 2 * width - x - 2 : x;
        current[at(x, y)] = current[at(sx, sy)];
      }
    }
  };

  for (let pass = 0; pass < passes; pass++) {
    mirrorBorder();
    let sumSquares = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const start = filterStart[y * width + x];
        const centre = at(x, y);
        let total = 0;
        for (let k = 0; k < taps; k++) total += weights[start + k] * current[centre + offsets[k]];
        next[y * width + x] = total;
        sumSquares += total * total;
      }
    }
    // Scale up and clip, so stripes saturate into solid ridges and furrows.
    const scale = 1.6 / (Math.sqrt(sumSquares / next.length) || 1);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const v = next[y * width + x] * scale;
        // Flush near-zero values to zero: very tiny floating point numbers are
        // dramatically slow to multiply, and can stall a pass for seconds.
        current[at(x, y)] = v > 1 ? 1 : v < -1 ? -1 : Math.abs(v) < 1e-6 ? 0 : v;
      }
    }
  }

  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) values[y * width + x] = current[at(x, y)];
  }
  return { width, height, values };
}
