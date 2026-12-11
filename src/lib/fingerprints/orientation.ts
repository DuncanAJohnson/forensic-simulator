/**
 * The direction ridges run at every point of a print.
 *
 * Cores and deltas are the "singular points" where ridge flow turns. Around a
 * core the ridges turn half a circle one way; around a delta, half a circle the
 * other way. Adding up those turns from every core and delta (the zero-pole
 * model of Sherlock and Monro) gives the flow of loops and whorls.
 *
 * On its own that model leaves the ridges above the pattern flat, but on a real
 * fingertip they arch over the top, so an "arch" bend is blended in towards the
 * top of the print.
 */

export interface Point {
  x: number;
  y: number;
}

export interface FlowOptions {
  cores: Point[];
  deltas: Point[];
  /** Overall tilt of the whole pattern, in radians. */
  tilt?: number;
  /** Where the fingertip's arch is centred, and how strongly ridges bend over it. */
  arch?: { centerX: number; top: number; bottom: number; width: number; strength: number };
}

export type Flow = (x: number, y: number) => number;

export function singularFlow({ cores, deltas, tilt = 0, arch }: FlowOptions): Flow {
  return (x, y) => {
    let angle = tilt;
    for (const d of deltas) angle -= Math.atan2(y - d.y, x - d.x) / 2;
    for (const c of cores) angle += Math.atan2(y - c.y, x - c.x) / 2;
    if (arch) {
      // Full strength at the top, fading out by `bottom`.
      const t = Math.min(1, Math.max(0, (arch.bottom - y) / (arch.bottom - arch.top)));
      const weight = t * t * (3 - 2 * t);
      angle += weight * Math.atan((arch.strength * (x - arch.centerX)) / arch.width);
    }
    return angle;
  };
}
