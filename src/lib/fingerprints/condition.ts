import { smoothNoise } from "./noise.ts";
import { between, type Random } from "./random.ts";
import type { Point } from "./types.ts";

/**
 * Making a print messy, the way prints lifted from a crime scene are: turned,
 * with part missing, or smudged. Whatever happens, the parts students must find
 * (every core and delta, and each line they count ridges along) stay in clear
 * view, so nobody is marked wrong for something they couldn't see.
 */

/** What must stay in clear view: landmarks, and the core-to-delta lines. */
export interface KeepClear {
  points: Point[];
  lines: [Point, Point][];
}

/** How far around a landmark must stay clear, so its ridges can be recognised. */
const LANDMARK_MARGIN = 18;

/** Turns a point by `angle` radians around `center` (clockwise on screen). */
export function rotate(p: Point, center: Point, angle: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

/** How far a rotated print is turned: 12 to 35 degrees either way. */
export function rotationAngle(random: Random): number {
  const side = random() < 0.5 ? -1 : 1;
  return (side * between(random, 12, 35) * Math.PI) / 180;
}

/**
 * Cuts away one side of the print along a slightly wavy line, as if only part
 * of the finger touched the surface. Leaves between about half and four fifths
 * of the print, with everything in `keep` well on the kept side. Changes
 * `outline` and `ink` in place.
 */
export function cutPartial(
  width: number,
  height: number,
  outline: Float32Array,
  ink: Float32Array,
  keep: KeepClear,
  random: Random,
) {
  const center = { x: width / 2, y: height / 2 };
  const wave = smoothNoise(random, 35);
  // Every point that must stay, including the ends of each counting line (a
  // straight cut keeps a whole line if it keeps both ends).
  const mustKeep = [...keep.points, ...keep.lines.flat()];
  // The print's own pixels, sampled, to judge how much a cut removes.
  const samples: Point[] = [];
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      if (outline[y * width + x] > 0.5) samples.push({ x, y });
    }
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    const angle = between(random, 0, Math.PI * 2);
    const n = { x: Math.cos(angle), y: Math.sin(angle) };
    const along = (p: Point) => (p.x - center.x) * n.x + (p.y - center.y) * n.y;
    const sorted = samples.map(along).sort((a, b) => a - b);
    const wanted = sorted[Math.floor(sorted.length * between(random, 0.5, 0.78))];
    const needed = Math.max(-Infinity, ...mustKeep.map(along)) + LANDMARK_MARGIN + 14;
    const cut = Math.max(wanted, needed);
    const kept = sorted.filter((d) => d < cut).length / sorted.length;
    if (kept > 0.8) continue;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const d = along({ x, y }) + wave(x, y) * 5;
        const fade = Math.min(1, Math.max(0, (cut - d) / 6));
        outline[i] *= fade;
        ink[i] *= fade;
      }
    }
    return;
  }
  // No direction left enough print to be worth cutting; leave it whole.
}

const distanceToLine = (p: Point, [a, b]: [Point, Point]) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

/**
 * How clearly the ridges show at each pixel: 1 everywhere, except for a few
 * smears where the finger slid or pressed too hard and the ridges blur into a
 * grey patch.
 */
export function smudgesFor(
  width: number,
  height: number,
  outline: Float32Array,
  keep: KeepClear,
  random: Random,
): Float32Array {
  const clarity = new Float32Array(width * height).fill(1);
  const edge = smoothNoise(random, 14);
  const count = 3 + Math.floor(random() * 3);
  for (let s = 0; s < count; s++) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const center = { x: between(random, 0, width), y: between(random, 0, height) };
      const radius = between(random, 24, 42);
      const stretch = between(random, 1.2, 1.9);
      const angle = between(random, 0, Math.PI);
      const strength = between(random, 0.8, 0.95);
      // Beyond 1.6 radii (1.9 with its wavy edge) a smear has all but faded,
      // so that is how far it must stay from anything students need to see.
      const reach = 1.9 * radius * stretch;
      if (outline[Math.round(center.y) * width + Math.round(center.x)] < 0.9) continue;
      if (keep.points.some((p) => Math.hypot(p.x - center.x, p.y - center.y) < reach + LANDMARK_MARGIN + 4)) continue;
      if (keep.lines.some((line) => distanceToLine(center, line) < reach + 4)) continue;

      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const box = Math.ceil(reach * 1.4);
      for (let y = Math.max(0, Math.floor(center.y - box)); y < Math.min(height, center.y + box); y++) {
        for (let x = Math.max(0, Math.floor(center.x - box)); x < Math.min(width, center.x + box); x++) {
          const dx = x - center.x;
          const dy = y - center.y;
          const u = (dx * cos + dy * sin) / (radius * stretch);
          const v = (-dx * sin + dy * cos) / radius;
          const q = Math.sqrt(u * u + v * v) * (1 + edge(x, y) * 0.15);
          if (q > 1.6) continue;
          const smear = strength * Math.exp(-q * q);
          const i = y * width + x;
          clarity[i] = Math.min(clarity[i], 1 - smear);
        }
      }
      break;
    }
  }
  return clarity;
}
