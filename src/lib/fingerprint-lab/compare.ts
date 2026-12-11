import { rotate } from "#lib/fingerprints/condition.ts";
import { RIDGE_PERIOD, TURN_CENTER } from "#lib/fingerprints/print.ts";
import type { AnswerKey, Point } from "#lib/fingerprints/types.ts";
import { checkClassify, pairMarks, type ClassifyAnswer, type ClassifyResult } from "./classify.ts";
import { MINUTIA_LEEWAY } from "./minutiae.ts";

/**
 * Compare questions: the student compares an unknown print with one or more
 * known prints and reaches an identification or an exclusion for each. An
 * identification is backed up with matching minutiae marked in pairs, up to
 * the activity's match threshold; an exclusion with a reason.
 */

/** One print in a comparison: its answer key, and how far it was turned. */
export interface PrintSide {
  key: AnswerKey;
  rotation: number;
}

export type Verdict = "identification" | "exclusion";
export type ExclusionReason = "subtype" | "ridge-count" | "minutia";

/** The same minutia, as the student marked it on the unknown print and on a known print. */
export interface MinutiaPair {
  unknown: Point | null;
  known: Point | null;
}

/** The student's work on one known print. */
export interface KnownAnswer {
  /** Only graded when the question asks for the known print to be classified. */
  classify: ClassifyAnswer;
  verdict: Verdict | null;
  /** Backs up an identification. */
  pairs: MinutiaPair[];
  /** Backs up an exclusion. */
  reason: ExclusionReason | null;
}

export interface CompareAnswer {
  unknown: ClassifyAnswer;
  knowns: KnownAnswer[];
}

export interface KnownResult {
  complete: boolean;
  correct: boolean;
  classify: ClassifyResult | null;
  verdictRight: boolean;
  /** For each pair, in order: is it the same minutia in both prints? */
  pairs: boolean[];
  goodPairs: number;
  /** Whether the exclusion's reason is true; null unless the student chose exclusion. */
  reasonRight: boolean | null;
}

export interface CompareResult {
  complete: boolean;
  correct: boolean;
  unknown: ClassifyResult;
  knowns: KnownResult[];
}

/** How far apart two impressions of one minutia may land on the finger. */
const SAME_PLACE = RIDGE_PERIOD;

/** Where a point of a print is on the finger itself, before the print was turned. */
const onFinger = (side: PrintSide, at: Point) => rotate(at, TURN_CENTER, -side.rotation);

/**
 * For each pair the student marked, in order: are both ends on minutiae, and
 * are those the same minutia of the finger? Each minutia counts in one pair.
 */
export function checkPairs(unknown: PrintSide, known: PrintSide, pairs: MinutiaPair[]): boolean[] {
  const usedUnknown = new Set<number>();
  const usedKnown = new Set<number>();
  const nearby = (side: PrintSide, at: Point, used: Set<number>) =>
    side.key.minutiae
      .map((m, index) => ({ index, distance: Math.hypot(m.at.x - at.x, m.at.y - at.y), m }))
      .filter((c) => c.distance <= MINUTIA_LEEWAY && !used.has(c.index))
      .sort((a, b) => a.distance - b.distance);

  return pairs.map((pair) => {
    if (!pair.unknown || !pair.known) return false;
    for (const u of nearby(unknown, pair.unknown, usedUnknown)) {
      const uAt = onFinger(unknown, u.m.at);
      for (const k of nearby(known, pair.known, usedKnown)) {
        const kAt = onFinger(known, k.m.at);
        if (Math.hypot(uAt.x - kAt.x, uAt.y - kAt.y) <= SAME_PLACE) {
          usedUnknown.add(u.index);
          usedKnown.add(k.index);
          return true;
        }
      }
    }
    return false;
  });
}

/** How many minutiae show in both prints: the most pairs a student could find. */
export function matchingMinutiae(unknown: PrintSide, known: PrintSide): number {
  const matches = pairMarks(
    unknown.key.minutiae.map((m) => onFinger(unknown, m.at)),
    known.key.minutiae.map((m) => onFinger(known, m.at)),
    SAME_PLACE,
  );
  return matches.filter((m) => m !== -1).length;
}

const sortedCounts = (key: AnswerKey) => key.ridgeCounts.map((r) => r.count).sort((a, b) => a - b);

/**
 * Whether a reason for an exclusion is true of these two prints. Any two
 * different fingers have minutiae that don't agree.
 */
export function reasonHolds(reason: ExclusionReason, unknown: AnswerKey, known: AnswerKey, sameFinger = false): boolean {
  if (reason === "subtype") return unknown.subtype !== known.subtype;
  if (reason === "ridge-count") return sortedCounts(unknown).join() !== sortedCounts(known).join();
  return !sameFinger;
}

export function checkCompare(
  unknown: PrintSide,
  knowns: { side: PrintSide; sameFinger: boolean }[],
  answer: CompareAnswer,
  { threshold, classifyKnowns }: { threshold: number; classifyKnowns: boolean },
): CompareResult {
  const unknownResult = checkClassify(unknown.key, answer.unknown);
  const results = knowns.map(({ side, sameFinger }, i): KnownResult => {
    const work = answer.knowns[i];
    const classify = classifyKnowns ? checkClassify(side.key, work.classify) : null;
    const verdictRight = work.verdict === (sameFinger ? "identification" : "exclusion");
    const identifying = work.verdict === "identification";
    const pairs = identifying ? checkPairs(unknown, side, work.pairs) : [];
    const goodPairs = pairs.filter(Boolean).length;
    const reasonRight =
      work.verdict === "exclusion" ? !!work.reason && reasonHolds(work.reason, unknown.key, side.key, sameFinger) : null;
    const backed = identifying
      ? work.pairs.length > 0 && work.pairs.every((p) => p.unknown && p.known)
      : work.verdict === "exclusion" && work.reason !== null;
    const complete = (classify?.complete ?? true) && backed;
    const correct =
      complete &&
      verdictRight &&
      (classify?.correct ?? true) &&
      (identifying ? goodPairs >= threshold && pairs.every(Boolean) : reasonRight === true);
    return { complete, correct, classify, verdictRight, pairs, goodPairs, reasonRight };
  });
  const complete = unknownResult.complete && results.every((r) => r.complete);
  return {
    complete,
    correct: complete && unknownResult.correct && results.every((r) => r.correct),
    unknown: unknownResult,
    knowns: results,
  };
}
