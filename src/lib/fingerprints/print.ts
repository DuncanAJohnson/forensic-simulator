import { smoothNoise } from "./noise.ts";
import { singularFlow, type Flow } from "./orientation.ts";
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
  cores: Point[];
  deltas: Point[];
  flow: Flow;
}

/** Where the cores and deltas go for a pattern subtype, varied a little by the seed. */
function layoutFor(settings: PrintSettings, random: Random): Layout {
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

  // A left loop's ridges enter and leave on the left, so its delta sits to the
  // right of the core; a right loop is the mirror image.
  const side = settings.subtype === "right-loop" ? -1 : 1;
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
function ridgeCountsFor(image: RidgeImage, { cores, deltas }: Layout): AnswerKey["ridgeCounts"] {
  if (cores.length === 0) return [];
  return deltas.map((delta) => {
    const distance = (core: Point) => Math.hypot(core.x - delta.x, core.y - delta.y);
    const core = cores.reduce((best, c) => (distance(c) < distance(best) ? c : best));
    return { core, delta, count: countRidges(image, core, delta) };
  });
}

export function generatePrint(settings: PrintSettings, seed: number): Print {
  const random = seededRandom(seed);
  const layout = layoutFor(settings, random);
  const wobble = smoothNoise(random, 90);
  const direction: Flow = (x, y) => layout.flow(x, y) + wobble(x, y) * 0.12;
  const field = growRidges({
    width: PRINT_WIDTH,
    height: PRINT_HEIGHT,
    period: RIDGE_PERIOD,
    random,
    direction,
  });
  const { outline, ink } = inkFor(random);

  const image: RidgeImage = {
    width: PRINT_WIDTH,
    height: PRINT_HEIGHT,
    isRidge: Uint8Array.from(field.values, (v) => (v > 0 ? 1 : 0)),
  };

  // Only trust minutiae well inside the outline: near the edge of a print,
  // ridges stop because the ink does, not because the ridge ends.
  const outlineAt = (x: number, y: number) => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= PRINT_WIDTH || py >= PRINT_HEIGHT) return 0;
    return outline[py * PRINT_WIDTH + px];
  };
  const reach = RIDGE_PERIOD * 1.5;
  const isInside = (x: number, y: number) =>
    [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].every(
      ([dx, dy]) => outlineAt(x + dx, y + dy) > 0.6,
    );

  const answerKey: AnswerKey = {
    subtype: settings.subtype,
    cores: layout.cores,
    deltas: layout.deltas,
    ridgeCounts: ridgeCountsFor(image, layout),
    minutiae: findMinutiae(image, { period: RIDGE_PERIOD, isInside }),
  };

  return {
    seed,
    settings,
    width: PRINT_WIDTH,
    height: PRINT_HEIGHT,
    ridges: field.values,
    outline,
    ink,
    answerKey,
  };
}
