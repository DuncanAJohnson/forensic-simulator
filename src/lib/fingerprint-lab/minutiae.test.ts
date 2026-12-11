import { describe, expect, it } from "vitest";
import { RIDGE_PERIOD } from "#lib/fingerprints/print.ts";
import type { AnswerKey, Minutia, MinutiaKind } from "#lib/fingerprints/types.ts";
import { checkFind, checkNames, pickCircled } from "./minutiae.ts";

const m = (kind: MinutiaKind, x: number, y: number): Minutia => ({ kind, at: { x, y } });

// A spread of minutiae 40 print pixels apart (five ridges), like a real print's answer key.
const KINDS: MinutiaKind[] = ["ridge-ending", "bifurcation", "dot", "spur", "enclosure", "bridge"];
const many: Minutia[] = Array.from({ length: 36 }, (_, i) => m(KINDS[i % KINDS.length], 40 + (i % 6) * 40, 60 + Math.floor(i / 6) * 40));
const key = (minutiae: Minutia[]): AnswerKey => ({ subtype: "left-loop", cores: [], deltas: [], ridgeCounts: [], minutiae });

describe("picking minutiae to circle", () => {
  it("picks the same ones every time for the same question", () => {
    expect(pickCircled(key(many), 5, null, 42)).toEqual(pickCircled(key(many), 5, null, 42));
    expect(pickCircled(key(many), 5, null, 42)).not.toEqual(pickCircled(key(many), 5, null, 43));
  });

  it("picks as many as asked, of different kinds where it can", () => {
    const picked = pickCircled(key(many), 5, null, 7);
    expect(picked).toHaveLength(5);
    expect(new Set(picked.map((p) => p.kind)).size).toBe(5);
  });

  it("only picks the kinds the teacher allowed", () => {
    const picked = pickCircled(key(many), 4, ["dot", "spur"], 7);
    expect(picked).toHaveLength(4);
    for (const p of picked) expect(["dot", "spur"]).toContain(p.kind);
  });

  it("keeps circles apart so they never overlap", () => {
    const crowded = [m("dot", 100, 100), m("spur", 104, 100), m("bridge", 100, 105), m("bifurcation", 200, 200)];
    const picked = pickCircled(key(crowded), 4, null, 1);
    expect(picked).toHaveLength(2);
    expect(Math.hypot(picked[0].at.x - picked[1].at.x, picked[0].at.y - picked[1].at.y)).toBeGreaterThanOrEqual(3 * RIDGE_PERIOD);
  });
});

describe("checking named minutiae", () => {
  const circled = [m("dot", 50, 50), m("bridge", 150, 150)];

  it("wants exactly the right kind for each circle", () => {
    expect(checkNames(circled, ["dot", "bridge"])).toEqual({ complete: true, correct: true, names: [true, true] });
    expect(checkNames(circled, ["short-ridge", "bridge"])).toEqual({ complete: true, correct: false, names: [false, true] });
  });

  it("is incomplete until every circle is named", () => {
    expect(checkNames(circled, ["dot", null]).complete).toBe(false);
  });
});

describe("checking found and labelled minutiae", () => {
  const answer = key([m("bifurcation", 100, 100), m("ridge-ending", 200, 120), m("dot", 150, 250)]);

  it("accepts a mark near a real minutia of the named kind", () => {
    const result = checkFind(answer, [{ at: { x: 108, y: 104 }, kind: "bifurcation" }], 1);
    expect(result).toMatchObject({ complete: true, correct: true, marks: [true], found: 1, needed: 1 });
  });

  it("rejects the wrong kind, or a mark too far away", () => {
    const wrongKind = checkFind(answer, [{ at: { x: 100, y: 100 }, kind: "ridge-ending" }], 1);
    expect(wrongKind.marks).toEqual([false]);
    const tooFar = checkFind(answer, [{ at: { x: 100, y: 100 + 1.5 * RIDGE_PERIOD + 1 }, kind: "bifurcation" }], 1);
    expect(tooFar.marks).toEqual([false]);
  });

  it("doesn't count the same minutia twice", () => {
    const result = checkFind(answer, [
      { at: { x: 100, y: 100 }, kind: "bifurcation" },
      { at: { x: 103, y: 101 }, kind: "bifurcation" },
    ], 2);
    expect(result.marks!.filter(Boolean)).toHaveLength(1);
    expect(result).toMatchObject({ found: 1, correct: false });
  });

  it("needs enough right marks and no wrong ones", () => {
    const marks = [
      { at: { x: 100, y: 100 }, kind: "bifurcation" as const },
      { at: { x: 200, y: 120 }, kind: "ridge-ending" as const },
    ];
    expect(checkFind(answer, marks, 3).correct).toBe(false);
    expect(checkFind(answer, marks, 2).correct).toBe(true);
    expect(checkFind(answer, [...marks, { at: { x: 30, y: 30 }, kind: "dot" }], 2).correct).toBe(false);
  });

  it("is incomplete until every mark has a kind", () => {
    expect(checkFind(answer, [{ at: { x: 100, y: 100 }, kind: null }], 1).complete).toBe(false);
  });
});
