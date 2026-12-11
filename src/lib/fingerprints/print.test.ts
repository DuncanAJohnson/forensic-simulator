import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePrint } from "./print.ts";
import { RIDGE_PERIOD } from "./print.ts";
import type { MinutiaKind, PatternSubtype, Point } from "./types.ts";

const KINDS: MinutiaKind[] = [
  "ridge-ending", "bifurcation", "double-bifurcation", "trifurcation",
  "short-ridge", "dot", "enclosure", "bridge", "spur",
];

describe("generatePrint", () => {
  it("rebuilds exactly the same print from the same seed", () => {
    const a = generatePrint({ subtype: "left-loop" }, 1234);
    const b = generatePrint({ subtype: "left-loop" }, 1234);
    expect(b.answerKey).toEqual(a.answerKey);
    expect(b.ridges).toEqual(a.ridges);
  });

  // Student links rebuild prints from their seeds, so a print must never change
  // once shared. If this fails, a change has altered every print ever made.
  it("draws seed 1 exactly as it always has", () => {
    const print = generatePrint({ subtype: "left-loop" }, 1);
    const ridgePixels = Uint8Array.from(print.ridges, (v) => (v > 0 ? 1 : 0));
    expect(createHash("md5").update(ridgePixels).digest("hex").slice(0, 10)).toBe("134b15d36e");
  });

  it("gives different seeds different prints", () => {
    const a = generatePrint({ subtype: "left-loop" }, 1);
    const b = generatePrint({ subtype: "left-loop" }, 2);
    expect(b.answerKey.minutiae).not.toEqual(a.answerKey.minutiae);
  });

  it.each([11, 12, 13])("draws a left loop with one core and its delta to the right (seed %i)", (seed) => {
    const { answerKey } = generatePrint({ subtype: "left-loop" }, seed);
    expect(answerKey.subtype).toBe("left-loop");
    expect(answerKey.cores).toHaveLength(1);
    expect(answerKey.deltas).toHaveLength(1);
    expect(answerKey.deltas[0].x).toBeGreaterThan(answerKey.cores[0].x);
  });

  it.each([21, 22, 23])("draws a right loop with its delta to the left (seed %i)", (seed) => {
    const { answerKey } = generatePrint({ subtype: "right-loop" }, seed);
    expect(answerKey.deltas[0].x).toBeLessThan(answerKey.cores[0].x);
  });

  it.each([31, 32, 33])("gives a loop one ridge count of a believable size (seed %i)", (seed) => {
    const { answerKey } = generatePrint({ subtype: "left-loop" }, seed);
    expect(answerKey.ridgeCounts).toHaveLength(1);
    expect(answerKey.ridgeCounts[0].count).toBeGreaterThanOrEqual(5);
    expect(answerKey.ridgeCounts[0].count).toBeLessThanOrEqual(20);
  });

  it.each([41, 42, 43])("lists a realistic number of minutiae, all well inside the print (seed %i)", (seed) => {
    const print = generatePrint({ subtype: "right-loop" }, seed);
    const { minutiae } = print.answerKey;
    expect(minutiae.length).toBeGreaterThanOrEqual(15);
    expect(minutiae.length).toBeLessThanOrEqual(150);
    for (const minutia of minutiae) {
      expect(KINDS).toContain(minutia.kind);
      const outline = print.outline[Math.round(minutia.at.y) * print.width + Math.round(minutia.at.x)];
      expect(outline).toBeGreaterThan(0.9);
    }
  });

  const SEEDS = [101, 102, 103, 104, 105, 106];
  const LANDMARKS: [PatternSubtype, number, number][] = [
    ["left-loop", 1, 1],
    ["right-loop", 1, 1],
    ["plain-whorl", 1, 2],
    ["central-pocket-loop-whorl", 1, 2],
    ["double-loop-whorl", 2, 2],
    ["plain-arch", 0, 0],
    ["tented-arch", 0, 0],
  ];

  describe.each(LANDMARKS)("a %s", (subtype, coreCount, deltaCount) => {
    it.each(SEEDS)(`has ${coreCount} core(s), ${deltaCount} delta(s) and a ridge count per delta (seed %i)`, (seed) => {
      const { answerKey } = generatePrint({ subtype }, seed);
      expect(answerKey.subtype).toBe(subtype);
      expect(answerKey.cores).toHaveLength(coreCount);
      expect(answerKey.deltas).toHaveLength(deltaCount);
      expect(answerKey.ridgeCounts.map((r) => r.delta)).toEqual(answerKey.deltas);
    });
  });

  // How far a core sits above the straight line joining a whorl's two deltas,
  // in ridges. Negative means below the line.
  const ridgesAboveDeltaLine = (core: Point, [a, b]: Point[]) => {
    const t = (core.x - a.x) / (b.x - a.x);
    return (a.y + t * (b.y - a.y) - core.y) / RIDGE_PERIOD;
  };

  it.each(SEEDS)("has whorl deltas on either side of the core (seed %i)", (seed) => {
    for (const subtype of ["plain-whorl", "central-pocket-loop-whorl", "double-loop-whorl"] as const) {
      const { cores, deltas } = generatePrint({ subtype }, seed).answerKey;
      const [left, right] = [...deltas].sort((a, b) => a.x - b.x);
      for (const core of cores) {
        expect(left.x).toBeLessThan(core.x);
        expect(right.x).toBeGreaterThan(core.x);
      }
    }
  });

  // A plain whorl's circling ridges reach down across the line between its
  // deltas; a central pocket's small whorl sits well above it.
  it.each(SEEDS)("puts a plain whorl's core close to the delta line (seed %i)", (seed) => {
    const { cores, deltas } = generatePrint({ subtype: "plain-whorl" }, seed).answerKey;
    expect(ridgesAboveDeltaLine(cores[0], deltas)).toBeLessThan(3);
  });

  it.each(SEEDS)("puts a central pocket's core well above the delta line (seed %i)", (seed) => {
    const { cores, deltas } = generatePrint({ subtype: "central-pocket-loop-whorl" }, seed).answerKey;
    expect(ridgesAboveDeltaLine(cores[0], deltas)).toBeGreaterThan(7);
  });

  it.each(SEEDS)("counts each double loop delta from the core nearest it (seed %i)", (seed) => {
    const { cores, ridgeCounts } = generatePrint({ subtype: "double-loop-whorl" }, seed).answerKey;
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
    expect(ridgeCounts.map((r) => r.core)).not.toEqual([cores[0], cores[0]]);
    for (const { core, delta, count } of ridgeCounts) {
      const nearest = Math.min(...cores.map((c) => distance(c, delta)));
      expect(distance(core, delta)).toBe(nearest);
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(20);
    }
  });

  it.each(SEEDS)("gives plain whorls a believable ridge count to each delta (seed %i)", (seed) => {
    const { ridgeCounts } = generatePrint({ subtype: "plain-whorl" }, seed).answerKey;
    for (const { count } of ridgeCounts) {
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(20);
    }
  });
});
