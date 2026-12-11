import { cutPartial, rotate, rotationAngle, smudgesFor, type KeepClear } from "./condition.ts";
import { smoothNoise } from "./noise.ts";
import { archFlow, combineFlows, singularFlow, type Flow } from "./orientation.ts";
import { between, seededRandom, type Random } from "./random.ts";
import { findMinutiae, type RidgeImage } from "./minutiae.ts";
import { countRidges } from "./ridgeCount.ts";
import { growRidges } from "./ridges.ts";
import type { AnswerKey, Point, Print, PrintSettings } from "./types.ts";

/** Every print is drawn on this grid; images are scaled up from it. */
export const PRINT_WIDTH = 320;
export const PRINT_HEIGHT = 400;
/** Distance between neighbouring ridges, in print pixels. */
export const RIDGE_PERIOD = 8;

interface Layout {
  /** The cores and deltas shown in the answer key. */
  cores: Point[];
  deltas: Point[];
  flow: Flow;
}

/** Where the cores and deltas go for a pattern subtype, varied a little by the seed. */
function layoutFor(settings: PrintSettings, random: Random): Layout {
  // Every pattern starts from these, drawn in this order, so that prints made
  // before more patterns were added still come out exactly the same.
  const centerX = PRINT_WIDTH / 2 + between(random, -18, 18);
  const coreY = between(random, 150, 185);
  const tilt = between(random, -0.12, 0.12);
  const arch = {
    centerX,
    top: 0,
    bottom: coreY + between(random, -10, 20),
    width: PRINT_WIDTH / 2,
    strength: between(random, 0.9, 1.4),
  };
  const pattern = { centerX, coreY, tilt, arch };

  switch (settings.subtype) {
    case "left-loop":
    case "right-loop":
      return loopLayout(settings.subtype === "right-loop" ? -1 : 1, pattern, random);
    case "plain-whorl":
    case "central-pocket-loop-whorl":
      return whorlLayout(settings.subtype === "central-pocket-loop-whorl", pattern, random);
    case "double-loop-whorl":
      return doubleLoopLayout(pattern, random);
    case "plain-arch":
    case "tented-arch":
      return archLayout(settings.subtype === "tented-arch", pattern, random);
  }
}

interface PatternBase {
  centerX: number;
  coreY: number;
  tilt: number;
  arch: { centerX: number; top: number; bottom: number; width: number; strength: number };
}

/**
 * A left loop's ridges enter and leave on the left, so its delta sits to the
 * right of the core (`side` 1); a right loop is the mirror image (`side` -1).
 */
function loopLayout(side: number, { centerX, coreY, tilt, arch }: PatternBase, random: Random): Layout {
  const core = { x: centerX - side * between(random, 5, 20), y: coreY };
  const delta = {
    x: core.x + side * between(random, 45, 70),
    y: core.y + between(random, 80, 105),
  };
  const cores = [core];
  const deltas = [delta];
  return { cores, deltas, flow: singularFlow({ cores, deltas, tilt, arch }) };
}

/**
 * A whorl's ridges circle all the way round, which takes two cores in the flow
 * model. Close together they read as one centre, which is the core students
 * mark. In a plain whorl the deltas sit level with that centre, so the circling
 * ridges cross the line between them; in a central pocket loop whorl the small
 * whorl sits well above the deltas.
 */
function whorlLayout(pocket: boolean, { centerX, coreY, tilt, arch }: PatternBase, random: Random): Layout {
  const center = { x: centerX, y: pocket ? coreY - between(random, 5, 20) : coreY + between(random, 0, 15) };
  const turn = between(random, 0, Math.PI);
  const gap = between(random, 3, 6);
  const modelCores = [
    { x: center.x + Math.cos(turn) * gap, y: center.y + Math.sin(turn) * gap },
    { x: center.x - Math.cos(turn) * gap, y: center.y - Math.sin(turn) * gap },
  ];
  const spread = pocket ? [55, 75] : [70, 90];
  const drop = pocket ? [80, 100] : [0, 18];
  const deltas = [-1, 1].map((side) => ({
    x: center.x + side * between(random, spread[0], spread[1]),
    y: center.y + between(random, drop[0], drop[1]),
  }));
  return { cores: [center], deltas, flow: singularFlow({ cores: modelCores, deltas, tilt, arch }) };
}

/**
 * Two loops wrapped around each other in an S shape: two cores side by side at
 * different heights, and a delta on each side.
 */
function doubleLoopLayout({ centerX, coreY, tilt, arch }: PatternBase, random: Random): Layout {
  // Which way the S turns: the lower core is on the left or on the right.
  const lowSide = random() < 0.5 ? -1 : 1;
  const across = between(random, 26, 34);
  const up = between(random, 16, 24);
  const cores = [
    { x: centerX + lowSide * across, y: coreY + up },
    { x: centerX - lowSide * across, y: coreY - up },
  ];
  const deltas = [-1, 1].map((side) => ({
    x: centerX + side * between(random, 75, 92),
    y: coreY + between(random, 45, 70),
  }));
  return { cores, deltas, flow: singularFlow({ cores, deltas, tilt: tilt + lowSide * 0.35, arch }) };
}

/**
 * Arches have no core or delta: ridges flow in on one side, rise over a hump
 * and flow out the other side. A tented arch rises to a sharp upthrust.
 */
function archLayout(tented: boolean, { centerX, coreY, tilt, arch }: PatternBase, random: Random): Layout {
  const hump = archFlow({
    centerX,
    peakY: coreY + between(random, 20, 45),
    spread: tented ? between(random, 70, 90) : between(random, 90, 115),
    width: tented ? between(random, 45, 60) : between(random, 70, 95),
    rise: tented ? between(random, 3.5, 5) : between(random, 1.3, 2),
    tented,
  });
  const fingertip = singularFlow({ cores: [], deltas: [], tilt: tilt * 0.5, arch });
  return { cores: [], deltas: [], flow: combineFlows(hump, fingertip) };
}

/**
 * The fingertip's outline (1 inside, fading to 0 at a slightly wobbly edge) and
 * how much ink reached each part, which is never perfectly even.
 */
function inkFor(random: Random): { outline: Float32Array; ink: Float32Array } {
  const edgeNoise = smoothNoise(random, 40);
  const pressure = smoothNoise(random, 70);
  const cx = PRINT_WIDTH / 2;
  const cy = PRINT_HEIGHT * 0.49;
  const rx = PRINT_WIDTH * 0.44;
  const ry = PRINT_HEIGHT * 0.49;
  const outline = new Float32Array(PRINT_WIDTH * PRINT_HEIGHT);
  const ink = new Float32Array(PRINT_WIDTH * PRINT_HEIGHT);
  for (let y = 0; y < PRINT_HEIGHT; y++) {
    for (let x = 0; x < PRINT_WIDTH; x++) {
      // A rounded-rectangle shape, like a rolled fingertip.
      const shape = Math.pow(Math.abs((x - cx) / rx), 2.4) + Math.pow(Math.abs((y - cy) / ry), 2.4);
      const edge = 1 + edgeNoise(x, y) * 0.06;
      const fade = Math.min(1, Math.max(0, (edge - shape) / 0.09));
      outline[y * PRINT_WIDTH + x] = fade;
      ink[y * PRINT_WIDTH + x] = fade * (0.78 + 0.22 * pressure(x, y));
    }
  }
  return { outline, ink };
}

/**
 * One ridge count per delta, from the core nearest that delta (the rule for
 * whorls with two cores; loops have just one of each).
 */
function ridgeCountsFor(image: RidgeImage, { cores, deltas }: Pick<Layout, "cores" | "deltas">): AnswerKey["ridgeCounts"] {
  if (cores.length === 0) return [];
  return deltas.map((delta) => {
    const distance = (core: Point) => Math.hypot(core.x - delta.x, core.y - delta.y);
    const core = cores.reduce((best, c) => (distance(c) < distance(best) ? c : best));
    return { core, delta, count: countRidges(image, core, delta) };
  });
}

/**
 * An image turned on the page: each pixel takes the (smoothly blended) value
 * from where it was before turning, or `outside` if that's off the page.
 */
function turnImage(values: Float32Array, toUpright: (p: Point) => Point, outside: number): Float32Array {
  const turned = new Float32Array(values.length);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= PRINT_WIDTH || y >= PRINT_HEIGHT ? outside : values[y * PRINT_WIDTH + x];
  for (let y = 0; y < PRINT_HEIGHT; y++) {
    for (let x = 0; x < PRINT_WIDTH; x++) {
      const from = toUpright({ x, y });
      const x0 = Math.floor(from.x);
      const y0 = Math.floor(from.y);
      const fx = from.x - x0;
      const fy = from.y - y0;
      const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
      const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
      turned[y * PRINT_WIDTH + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return turned;
}

/** Where to turn a rotated print around: the middle of the fingertip. */
export const TURN_CENTER = { x: PRINT_WIDTH / 2, y: PRINT_HEIGHT * 0.49 };

export function generatePrint(settings: PrintSettings, seed: number): Print {
  const random = seededRandom(seed);
  const condition = settings.condition ?? {};
  // Messiness draws from its own random numbers, so a clean print comes out
  // exactly the same as it did before conditions existed, and every
  // impression of the finger has the same ridges but its own mess.
  const impression = Math.imul(settings.impression ?? 0, 0x27d4eb2f);
  const mess = seededRandom(Math.imul(seed ^ 0x5bd1e995 ^ impression, 0x9e3779b1));

  // The finger itself: grown upright, so every impression shares its ridges.
  const upright = layoutFor(settings, random);
  const wobble = smoothNoise(random, 90);
  const field = growRidges({
    width: PRINT_WIDTH,
    height: PRINT_HEIGHT,
    period: RIDGE_PERIOD,
    random,
    direction: (x, y) => upright.flow(x, y) + wobble(x, y) * 0.12,
  });
  let ridges = field.values;
  let { outline, ink } = inkFor(random);

  // A rotated print is the same finger turned on the page.
  const turn = condition.rotated ? rotationAngle(mess) : 0;
  let layout: Pick<Layout, "cores" | "deltas"> = upright;
  if (turn) {
    const turned = (p: Point) => rotate(p, TURN_CENTER, turn);
    layout = { cores: upright.cores.map(turned), deltas: upright.deltas.map(turned) };
    const toUpright = (p: Point) => rotate(p, TURN_CENTER, -turn);
    ridges = turnImage(ridges, toUpright, -1);
    outline = turnImage(outline, toUpright, 0);
    ink = turnImage(ink, toUpright, 0);
  }

  const image: RidgeImage = {
    width: PRINT_WIDTH,
    height: PRINT_HEIGHT,
    isRidge: Uint8Array.from(ridges, (v) => (v > 0 ? 1 : 0)),
  };
  const ridgeCounts = ridgeCountsFor(image, layout);

  const keep: KeepClear = {
    points: [...layout.cores, ...layout.deltas],
    lines: ridgeCounts.map(({ core, delta }) => [core, delta]),
  };
  if (condition.partial) cutPartial(PRINT_WIDTH, PRINT_HEIGHT, outline, ink, keep, mess);
  const clarity = condition.smudged
    ? smudgesFor(PRINT_WIDTH, PRINT_HEIGHT, outline, keep, mess)
    : new Float32Array(PRINT_WIDTH * PRINT_HEIGHT).fill(1);

  // Only trust minutiae well inside the outline and clear of smudges: near the
  // edge of a print, ridges stop because the ink does, not because the ridge
  // ends, and in a smudge nobody can tell.
  const clearAt = (x: number, y: number) => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= PRINT_WIDTH || py >= PRINT_HEIGHT) return false;
    const i = py * PRINT_WIDTH + px;
    return outline[i] > 0.6 && clarity[i] > 0.9;
  };
  const reach = RIDGE_PERIOD * 1.5;
  const isInside = (x: number, y: number) =>
    [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].every(([dx, dy]) => clearAt(x + dx, y + dy));

  const answerKey: AnswerKey = {
    subtype: settings.subtype,
    cores: layout.cores,
    deltas: layout.deltas,
    ridgeCounts,
    minutiae: findMinutiae(image, { period: RIDGE_PERIOD, isInside }),
  };

  return {
    seed,
    settings,
    width: PRINT_WIDTH,
    height: PRINT_HEIGHT,
    ridges,
    outline,
    ink,
    clarity,
    rotation: turn,
    answerKey,
  };
}
