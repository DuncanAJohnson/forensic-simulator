import { RIDGE_PERIOD } from "#lib/fingerprints/print.ts";
import type { AnswerKey, PatternSubtype, Point } from "#lib/fingerprints/types.ts";

/** A delta the student marked, with the ridge count they gave for it. */
export interface DeltaMark {
  at: Point;
  ridgeCount: number | null;
}

/** What a student gives for a Classify question. */
export interface ClassifyAnswer {
  subtype: PatternSubtype | null;
  cores: Point[];
  deltas: DeltaMark[];
}

export interface ClassifyResult {
  /** False until a pattern is chosen and every delta has a ridge count. */
  complete: boolean;
  correct: boolean;
  subtypeRight: boolean;
  /** For each core the student marked, in order: is it on a real core? */
  cores: boolean[];
  missedCores: number;
  /**
   * For each delta the student marked: is it on a real delta, and if so, is
   * its ridge count right? (A misplaced delta's count isn't judged.)
   */
  deltas: { placed: boolean; countRight: boolean | null }[];
  missedDeltas: number;
}

/** Which kind of mark a tap on the print adds. */
export type MarkMode = "core" | "delta";

/** Deltas are named A, B, … in the order the student marked them. */
export const deltaName = (index: number) => String.fromCharCode(65 + index);

/** How close a mark must be to a core or delta: about two ridge widths. */
export const MARK_LEEWAY = 2 * RIDGE_PERIOD;

/**
 * Pairs marks with true points, one to one, closest pairs first, ignoring any
 * pair further apart than the leeway. Returns, for each mark, the index of its
 * true point or -1.
 */
export function pairMarks(marks: Point[], truths: Point[], leeway = MARK_LEEWAY): number[] {
  const pairs: { mark: number; truth: number; distance: number }[] = [];
  marks.forEach((m, mark) =>
    truths.forEach((t, truth) => {
      const distance = Math.hypot(m.x - t.x, m.y - t.y);
      if (distance <= leeway) pairs.push({ mark, truth, distance });
    }),
  );
  pairs.sort((a, b) => a.distance - b.distance);
  const matched = marks.map(() => -1);
  const taken = new Set<number>();
  for (const { mark, truth } of pairs) {
    if (matched[mark] !== -1 || taken.has(truth)) continue;
    matched[mark] = truth;
    taken.add(truth);
  }
  return matched;
}

export function checkClassify(key: AnswerKey, answer: ClassifyAnswer): ClassifyResult {
  const coreMatches = pairMarks(answer.cores, key.cores);
  const deltaMatches = pairMarks(
    answer.deltas.map((d) => d.at),
    key.deltas,
  );

  const cores = coreMatches.map((m) => m !== -1);
  const deltas = answer.deltas.map((mark, i) => {
    const truth = deltaMatches[i];
    if (truth === -1) return { placed: false, countRight: null };
    const delta = key.deltas[truth];
    const expected = key.ridgeCounts.find((r) => r.delta.x === delta.x && r.delta.y === delta.y)?.count;
    return { placed: true, countRight: mark.ridgeCount === expected };
  });
  const missedCores = key.cores.length - cores.filter(Boolean).length;
  const missedDeltas = key.deltas.length - deltas.filter((d) => d.placed).length;
  const subtypeRight = answer.subtype === key.subtype;

  return {
    complete: answer.subtype !== null && answer.deltas.every((d) => Number.isInteger(d.ridgeCount)),
    correct:
      subtypeRight &&
      missedCores === 0 &&
      missedDeltas === 0 &&
      cores.every(Boolean) &&
      deltas.every((d) => d.placed && d.countRight),
    subtypeRight,
    cores,
    missedCores,
    deltas,
    missedDeltas,
  };
}
