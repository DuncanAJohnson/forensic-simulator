import { describe, expect, it } from "vitest";
import type { AnswerKey } from "#lib/fingerprints/types.ts";
import { checkClassify, type ClassifyAnswer } from "./classify.ts";

// Ridges are 8 print pixels apart, so the leeway of two ridge widths is 16.
const loop: AnswerKey = {
  subtype: "left-loop",
  cores: [{ x: 150, y: 160 }],
  deltas: [{ x: 210, y: 250 }],
  ridgeCounts: [{ core: { x: 150, y: 160 }, delta: { x: 210, y: 250 }, count: 9 }],
  minutiae: [],
};

const doubleLoop: AnswerKey = {
  subtype: "double-loop-whorl",
  cores: [{ x: 130, y: 180 }, { x: 190, y: 150 }],
  deltas: [{ x: 70, y: 240 }, { x: 250, y: 235 }],
  ridgeCounts: [
    { core: { x: 130, y: 180 }, delta: { x: 70, y: 240 }, count: 6 },
    { core: { x: 190, y: 150 }, delta: { x: 250, y: 235 }, count: 11 },
  ],
  minutiae: [],
};

const arch: AnswerKey = { subtype: "plain-arch", cores: [], deltas: [], ridgeCounts: [], minutiae: [] };

const perfectLoop: ClassifyAnswer = {
  subtype: "left-loop",
  cores: [{ x: 150, y: 160 }],
  deltas: [{ at: { x: 210, y: 250 }, ridgeCount: 9 }],
};

describe("checking a Classify answer", () => {
  it("accepts a fully right answer", () => {
    const result = checkClassify(loop, perfectLoop);
    expect(result).toMatchObject({ complete: true, correct: true, subtypeRight: true, missedCores: 0, missedDeltas: 0 });
    expect(result.cores).toEqual([true]);
    expect(result.deltas).toEqual([{ placed: true, countRight: true }]);
  });

  it("accepts marks up to two ridge widths away, and no further", () => {
    const near = checkClassify(loop, { ...perfectLoop, cores: [{ x: 150 + 11, y: 160 + 11 }] });
    expect(near.cores).toEqual([true]);
    const far = checkClassify(loop, { ...perfectLoop, cores: [{ x: 150, y: 160 + 17 }] });
    expect(far.cores).toEqual([false]);
    expect(far.missedCores).toBe(1);
    expect(far.correct).toBe(false);
  });

  it("marks the pattern wrong but still judges the marks", () => {
    const result = checkClassify(loop, { ...perfectLoop, subtype: "right-loop" });
    expect(result.correct).toBe(false);
    expect(result.subtypeRight).toBe(false);
    expect(result.cores).toEqual([true]);
  });

  it("wants the exact ridge count", () => {
    const result = checkClassify(loop, { ...perfectLoop, deltas: [{ at: { x: 210, y: 250 }, ridgeCount: 10 }] });
    expect(result.correct).toBe(false);
    expect(result.deltas).toEqual([{ placed: true, countRight: false }]);
  });

  it("marks an extra core wrong", () => {
    const result = checkClassify(loop, { ...perfectLoop, cores: [{ x: 150, y: 160 }, { x: 90, y: 90 }] });
    expect(result.cores).toEqual([true, false]);
    expect(result.correct).toBe(false);
  });

  it("doesn't let two marks claim the same core", () => {
    const result = checkClassify(loop, { ...perfectLoop, cores: [{ x: 152, y: 160 }, { x: 148, y: 160 }] });
    expect(result.cores.filter(Boolean)).toHaveLength(1);
  });

  it("counts a missed delta, and doesn't judge the count of a misplaced one", () => {
    const result = checkClassify(doubleLoop, {
      subtype: "double-loop-whorl",
      cores: doubleLoop.cores,
      deltas: [{ at: { x: 70, y: 240 }, ridgeCount: 6 }, { at: { x: 200, y: 300 }, ridgeCount: 11 }],
    });
    expect(result.missedDeltas).toBe(1);
    expect(result.deltas).toEqual([{ placed: true, countRight: true }, { placed: false, countRight: null }]);
    expect(result.correct).toBe(false);
  });

  it("checks each delta's count against that delta", () => {
    const swapped = checkClassify(doubleLoop, {
      subtype: "double-loop-whorl",
      cores: doubleLoop.cores,
      deltas: [{ at: { x: 70, y: 240 }, ridgeCount: 11 }, { at: { x: 250, y: 235 }, ridgeCount: 6 }],
    });
    expect(swapped.deltas.map((d) => d.countRight)).toEqual([false, false]);
    const right = checkClassify(doubleLoop, {
      subtype: "double-loop-whorl",
      cores: [...doubleLoop.cores].reverse(),
      deltas: [{ at: { x: 250, y: 235 }, ridgeCount: 11 }, { at: { x: 70, y: 240 }, ridgeCount: 6 }],
    });
    expect(right.correct).toBe(true);
  });

  it("accepts an arch with no cores or deltas, so no ridge count", () => {
    expect(checkClassify(arch, { subtype: "plain-arch", cores: [], deltas: [] }).correct).toBe(true);
    const marked = checkClassify(arch, { subtype: "plain-arch", cores: [{ x: 160, y: 200 }], deltas: [] });
    expect(marked.correct).toBe(false);
    expect(marked.cores).toEqual([false]);
  });

  it("calls an answer incomplete until it has a pattern and a count for every delta", () => {
    expect(checkClassify(loop, { ...perfectLoop, subtype: null }).complete).toBe(false);
    expect(
      checkClassify(loop, { ...perfectLoop, deltas: [{ at: { x: 210, y: 250 }, ridgeCount: null }] }).complete,
    ).toBe(false);
  });
});
