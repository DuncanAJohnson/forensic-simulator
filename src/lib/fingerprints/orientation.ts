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

export interface ArchOptions {
  centerX: number;
  /** The height where the ridges rise most. */
  peakY: number;
  /** How far the rise spreads up and down the print. */
  spread: number;
  /** How wide the hump is. */
  width: number;
  /** How steeply ridges rise at the hump. */
  rise: number;
  /** A tented arch rises to a sharp point; a plain arch to a smooth wave. */
  tented: boolean;
}

/**
 * The flow of an arch: ridges enter on one side, rise over a hump and leave on
 * the other side, with no core or delta. Each ridge follows the slope of a bump
 * whose height is greatest at `peakY` and fades away above and below it.
 */
export function archFlow(options: ArchOptions): Flow {
  const { centerX, peakY, spread, width, rise, tented } = options;
  return (x, y) => {
    const strength = rise * Math.exp(-(((y - peakY) / spread) ** 2));
    const u = (x - centerX) / width;
    // The slope of the bump at this point (image y runs downwards, so a rise
    // towards the middle is a positive slope on the left).
    const slope = tented
      ? (u / Math.sqrt(u * u + 0.004)) * Math.exp(-Math.abs(u) * 1.6)
      : 2 * u * Math.exp(-u * u);
    return Math.atan(strength * slope);
  };
}

/** Adds two flows' angles together, e.g. a pattern plus the fingertip's own arch. */
export function combineFlows(...flows: Flow[]): Flow {
  return (x, y) => flows.reduce((angle, flow) => angle + flow(x, y), 0);
}
