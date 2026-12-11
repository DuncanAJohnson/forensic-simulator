import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePrint } from "./print.ts";
import type { MinutiaKind } from "./types.ts";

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
});
