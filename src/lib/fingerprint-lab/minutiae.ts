import { RIDGE_PERIOD } from "#lib/fingerprints/print.ts";
import { seededRandom } from "#lib/fingerprints/random.ts";
import type { AnswerKey, Minutia, MinutiaKind, Point } from "#lib/fingerprints/types.ts";
import { pairMarks } from "./classify.ts";

/**
 * Minutiae questions. In "name the circled ones" the app circles some
 * minutiae and the student names each kind. In "find and label" the student
 * marks minutiae anywhere on the print and names them.
 */

/** Circles closer than this would overlap and confuse students. */
const CIRCLE_SPACING = 3 * RIDGE_PERIOD;
/** How close a "find and label" mark must be to the real minutia. */
export const MINUTIA_LEEWAY = 1.5 * RIDGE_PERIOD;

/**
 * Which minutiae a "name the circled ones" question circles: the same ones
 * for every student, since they come from the question's own seed. Mixes the
 * kinds as much as it can, and keeps circles apart. May circle fewer than
 * asked when the print hasn't enough of the allowed kinds.
 */
export function pickCircled(key: AnswerKey, count: number, kinds: MinutiaKind[] | null, seed: number): Minutia[] {
  const random = seededRandom(seed ^ 0x2c1b3c6d);
  const shuffle = <T>(items: T[]) => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const allowed = key.minutiae.filter((m) => !kinds || kinds.includes(m.kind));
  // One shuffled queue per kind; take from each kind in turn for variety.
  const byKind = new Map<MinutiaKind, Minutia[]>();
  for (const minutia of shuffle(allowed)) byKind.set(minutia.kind, [...(byKind.get(minutia.kind) ?? []), minutia]);
  const queues = shuffle([...byKind.values()]);

  const picked: Minutia[] = [];
  const farEnough = (m: Minutia) =>
    picked.every((p) => Math.hypot(p.at.x - m.at.x, p.at.y - m.at.y) >= CIRCLE_SPACING);
  while (picked.length < count && queues.some((q) => q.length)) {
    for (const queue of queues) {
      if (picked.length >= count) break;
      // Take the next of this kind that isn't crowding a circle already picked.
      while (queue.length) {
        const next = queue.shift()!;
        if (farEnough(next)) {
          picked.push(next);
          break;
        }
      }
    }
  }
  return picked;
}

export interface FoundMark {
  at: Point;
  kind: MinutiaKind | null;
}

/** A student's answer: names for the circled ones, or their own marks. */
export interface MinutiaeAnswer {
  names: (MinutiaKind | null)[];
  marks: FoundMark[];
}

export interface MinutiaeResult {
  complete: boolean;
  correct: boolean;
  /** "Name the circled ones": is each name right? */
  names?: boolean[];
  /** "Find and label": is each mark on a real minutia of the kind named? */
  marks?: boolean[];
  found?: number;
  needed?: number;
}

export function checkNames(circled: Minutia[], names: (MinutiaKind | null)[]): MinutiaeResult {
  const right = circled.map((m, i) => names[i] === m.kind);
  return {
    complete: circled.every((_, i) => names[i] != null),
    correct: right.every(Boolean),
    names: right,
  };
}

export function checkFind(key: AnswerKey, marks: FoundMark[], needed: number): MinutiaeResult {
  // Pair marks with minutiae kind by kind, so a mark only ever matches a
  // minutia of the kind it names, and no minutia is counted twice.
  const right = marks.map(() => false);
  const kinds = new Set(marks.map((m) => m.kind).filter((k): k is MinutiaKind => k !== null));
  for (const kind of kinds) {
    const indexes = marks.flatMap((m, i) => (m.kind === kind ? [i] : []));
    const truths = key.minutiae.filter((m) => m.kind === kind).map((m) => m.at);
    pairMarks(indexes.map((i) => marks[i].at), truths, MINUTIA_LEEWAY).forEach((match, j) => {
      if (match !== -1) right[indexes[j]] = true;
    });
  }
  const found = right.filter(Boolean).length;
  return {
    complete: marks.length > 0 && marks.every((m) => m.kind !== null),
    correct: found >= needed && right.every(Boolean),
    marks: right,
    found,
    needed,
  };
}
