import { describe, expect, it } from "vitest";
import { rotate } from "#lib/fingerprints/condition.ts";
import { TURN_CENTER } from "#lib/fingerprints/print.ts";
import type { AnswerKey, Minutia, Point } from "#lib/fingerprints/types.ts";
import type { ClassifyAnswer } from "./classify.ts";
import {
  checkCompare,
  checkPairs,
  matchingMinutiae,
  reasonHolds,
  type CompareAnswer,
  type KnownAnswer,
  type PrintSide,
} from "./compare.ts";

/** A finger with five minutiae well apart, as an upright clean print shows it. */
const FINGER: Minutia[] = [
  { kind: "bifurcation", at: { x: 100, y: 120 } },
  { kind: "ridge-ending", at: { x: 200, y: 140 } },
  { kind: "dot", at: { x: 150, y: 220 } },
  { kind: "spur", at: { x: 90, y: 300 } },
  { kind: "enclosure", at: { x: 230, y: 280 } },
];

const loopKey = (minutiae: Minutia[], count = 12): AnswerKey => ({
  subtype: "left-loop",
  cores: [{ x: 150, y: 180 }],
  deltas: [{ x: 230, y: 260 }],
  ridgeCounts: [{ core: { x: 150, y: 180 }, delta: { x: 230, y: 260 }, count }],
  minutiae,
});

const TURN = 0.5;
const turned = (p: Point) => rotate(p, TURN_CENTER, TURN);

/** The crime scene print: the same finger turned, with one minutia lost in a smudge. */
const unknown: PrintSide = {
  key: loopKey(FINGER.slice(0, 4).map((m) => ({ ...m, at: turned(m.at) }))),
  rotation: TURN,
};
/** The same finger, inked upright on a card. */
const sameFinger: PrintSide = { key: loopKey(FINGER), rotation: 0 };
/** Someone else's left loop, with a different ridge count. */
const otherFinger: PrintSide = {
  key: loopKey(
    [
      { kind: "bifurcation", at: { x: 60, y: 90 } },
      { kind: "ridge-ending", at: { x: 260, y: 330 } },
    ],
    9,
  ),
  rotation: 0,
};

const near = (p: Point, dx = 3, dy = -2) => ({ x: p.x + dx, y: p.y + dy });

const classifyRight = (key: AnswerKey): ClassifyAnswer => ({
  subtype: key.subtype,
  cores: key.cores,
  deltas: key.ridgeCounts.map((r) => ({ at: r.delta, ridgeCount: r.count })),
});

const pairsFor = (indexes: number[]) =>
  indexes.map((i) => ({ unknown: near(turned(FINGER[i].at)), known: near(FINGER[i].at, -2, 4) }));

const known = (overrides: Partial<KnownAnswer>): KnownAnswer => ({
  classify: classifyRight(sameFinger.key),
  verdict: null,
  pairs: [],
  reason: null,
  ...overrides,
});

describe("checkPairs", () => {
  it("accepts a pair marked on the same minutia in both prints, however the unknown print is turned", () => {
    expect(checkPairs(unknown, sameFinger, pairsFor([0, 2]))).toEqual([true, true]);
  });

  it("rejects a pair joining two different minutiae", () => {
    const crossed = [{ unknown: near(turned(FINGER[0].at)), known: near(FINGER[1].at) }];
    expect(checkPairs(unknown, sameFinger, crossed)).toEqual([false]);
  });

  it("rejects a pair whose mark isn't on a minutia at all", () => {
    const blank = [{ unknown: { x: 160, y: 60 }, known: { x: 160, y: 60 } }];
    expect(checkPairs(unknown, sameFinger, blank)).toEqual([false]);
  });

  it("counts each minutia in only one pair", () => {
    expect(checkPairs(unknown, sameFinger, pairsFor([1, 1]))).toEqual([true, false]);
  });
});

describe("matchingMinutiae", () => {
  it("counts the minutiae that show in both prints", () => {
    expect(matchingMinutiae(unknown, sameFinger)).toBe(4);
    expect(matchingMinutiae(unknown, otherFinger)).toBe(0);
  });
});

describe("reasonHolds", () => {
  it("says a different ridge count is a reason only when the counts differ", () => {
    expect(reasonHolds("ridge-count", unknown.key, otherFinger.key)).toBe(true);
    expect(reasonHolds("ridge-count", unknown.key, sameFinger.key)).toBe(false);
  });

  it("says a different pattern subtype is a reason only when the subtypes differ", () => {
    expect(reasonHolds("subtype", unknown.key, otherFinger.key)).toBe(false);
    expect(reasonHolds("subtype", unknown.key, { ...otherFinger.key, subtype: "plain-whorl" })).toBe(true);
  });
});

describe("checkCompare", () => {
  const answer = (knownAnswer: KnownAnswer): CompareAnswer => ({
    unknown: classifyRight(unknown.key),
    knowns: [knownAnswer],
  });
  const check = (knownAnswer: KnownAnswer, side = sameFinger, threshold = 3) =>
    checkCompare(unknown, [{ side, sameFinger: side === sameFinger }], answer(knownAnswer), { threshold, classifyKnowns: true });

  it("accepts an identification backed by enough right pairs", () => {
    const result = check(known({ verdict: "identification", pairs: pairsFor([0, 1, 2]) }));
    expect(result.complete).toBe(true);
    expect(result.correct).toBe(true);
    expect(result.knowns[0].goodPairs).toBe(3);
  });

  it("holds back an identification with too few pairs", () => {
    const result = check(known({ verdict: "identification", pairs: pairsFor([0, 1]) }));
    expect(result.complete).toBe(true);
    expect(result.correct).toBe(false);
    expect(result.knowns[0].verdictRight).toBe(true);
  });

  it("holds back an identification with a wrong pair, even past the threshold", () => {
    const wrong = { unknown: near(turned(FINGER[3].at)), known: near(FINGER[0].at) };
    const result = check(known({ verdict: "identification", pairs: [...pairsFor([0, 1, 2]), wrong] }));
    expect(result.correct).toBe(false);
    expect(result.knowns[0].pairs).toEqual([true, true, true, false]);
  });

  it("accepts an exclusion only with a reason that is true", () => {
    const exclusion = (reason: KnownAnswer["reason"]) =>
      check(known({ verdict: "exclusion", reason, classify: classifyRight(otherFinger.key) }), otherFinger);
    expect(exclusion("ridge-count").correct).toBe(true);
    expect(exclusion("minutia").correct).toBe(true);
    expect(exclusion("subtype").correct).toBe(false);
    expect(exclusion("subtype").knowns[0].reasonRight).toBe(false);
  });

  it("rejects calling the same finger an exclusion", () => {
    const result = check(known({ verdict: "exclusion", reason: "minutia" }));
    expect(result.correct).toBe(false);
    expect(result.knowns[0].verdictRight).toBe(false);
  });

  it("also grades the classification of both prints", () => {
    const result = check(known({ verdict: "identification", pairs: pairsFor([0, 1, 2]), classify: { ...classifyRight(sameFinger.key), subtype: "right-loop" } }));
    expect(result.correct).toBe(false);
    expect(result.knowns[0].classify?.subtypeRight).toBe(false);
  });

  it("waits for a decision, its backing, and both ends of every pair", () => {
    expect(check(known({})).complete).toBe(false);
    expect(check(known({ verdict: "exclusion" })).complete).toBe(false);
    expect(check(known({ verdict: "identification" })).complete).toBe(false);
    const halfPair = [...pairsFor([0]), { unknown: { x: 1, y: 1 }, known: null }];
    expect(check(known({ verdict: "identification", pairs: halfPair })).complete).toBe(false);
  });
});
