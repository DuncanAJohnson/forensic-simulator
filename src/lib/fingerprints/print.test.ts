import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePrint } from "./print.ts";
import { RIDGE_PERIOD, TURN_CENTER } from "./print.ts";
import { rotate } from "./condition.ts";
import type { Condition, MinutiaKind, PatternSubtype, Point, Print } from "./types.ts";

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
  // The same for messy prints: the crime scene print of the ready-made lineup,
  // a second impression that is partial, smudged and rotated.
  it("draws a messy second impression exactly as it always has", () => {
    const print = generatePrint(
      { subtype: "right-loop", impression: 1, condition: { partial: true, smudged: true, rotated: true } },
      6100,
    );
    const hash = createHash("md5");
    hash.update(Uint8Array.from(print.ridges, (v) => (v > 0 ? 1 : 0)));
    hash.update(Uint8Array.from(print.outline, (v) => Math.round(v * 255)));
    hash.update(Uint8Array.from(print.clarity, (v) => Math.round(v * 255)));
    expect(hash.digest("hex").slice(0, 10)).toBe("596e7b65f2");
  });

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

  describe("condition", () => {
    const CONDITIONS: Condition[] = [
      { partial: true },
      { smudged: true },
      { rotated: true },
      { partial: true, smudged: true, rotated: true },
    ];
    const PATTERNS: PatternSubtype[] = ["right-loop", "plain-whorl", "double-loop-whorl", "tented-arch"];
    const CASES = CONDITIONS.flatMap((condition, i) =>
      PATTERNS.map((subtype, j) => [JSON.stringify(condition), subtype, 300 + i * 10 + j] as const),
    );

    const at = (field: Float32Array, print: Print, p: Point) =>
      field[Math.round(p.y) * print.width + Math.round(p.x)];
    // Can a student see this point clearly: inside the print and not smudged?
    const clear = (print: Print, p: Point) =>
      p.x >= 0 && p.y >= 0 && p.x < print.width && p.y < print.height &&
      at(print.outline, print, p) > 0.9 && at(print.clarity, print, p) > 0.9;

    it("leaves a clean print exactly as it was", () => {
      const clean = generatePrint({ subtype: "left-loop" }, 1);
      const alsoClean = generatePrint({ subtype: "left-loop", condition: {} }, 1);
      expect(alsoClean.ridges).toEqual(clean.ridges);
      expect(alsoClean.answerKey).toEqual(clean.answerKey);
    });

    it.each(CASES)("keeps every core, delta and ridge count line in view (%s %s, seed %i)", (condition, subtype, seed) => {
      const print = generatePrint({ subtype, condition: JSON.parse(condition) }, seed);
      const { cores, deltas, ridgeCounts } = print.answerKey;
      // A ridge or two around each landmark must show too, or it can't be recognised.
      const around = (p: Point) =>
        [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({
          x: p.x + dx * RIDGE_PERIOD * 2,
          y: p.y + dy * RIDGE_PERIOD * 2,
        }));
      for (const landmark of [...cores, ...deltas]) {
        for (const p of around(landmark)) expect(clear(print, p)).toBe(true);
      }
      for (const { core, delta } of ridgeCounts) {
        for (let t = 0; t <= 1; t += 0.05) {
          expect(clear(print, { x: core.x + (delta.x - core.x) * t, y: core.y + (delta.y - core.y) * t })).toBe(true);
        }
      }
    });

    it.each(CASES)("only lists minutiae a student can see (%s %s, seed %i)", (condition, subtype, seed) => {
      const print = generatePrint({ subtype, condition: JSON.parse(condition) }, seed);
      expect(print.answerKey.minutiae.length).toBeGreaterThanOrEqual(10);
      for (const minutia of print.answerKey.minutiae) expect(clear(print, minutia.at)).toBe(true);
    });

    const visibleArea = (print: Print) => print.outline.reduce((sum, v) => sum + v, 0);

    it.each([401, 402, 403, 404])("cuts away a good part of a partial print (seed %i)", (seed) => {
      const clean = generatePrint({ subtype: "left-loop" }, seed);
      const partial = generatePrint({ subtype: "left-loop", condition: { partial: true } }, seed);
      expect(visibleArea(partial) / visibleArea(clean)).toBeLessThan(0.85);
      expect(visibleArea(partial) / visibleArea(clean)).toBeGreaterThan(0.35);
    });

    it.each([411, 412, 413, 414])("smudges part of a smudged print (seed %i)", (seed) => {
      const print = generatePrint({ subtype: "plain-whorl", condition: { smudged: true } }, seed);
      const smudged = print.clarity.filter((v, i) => v < 0.5 && print.outline[i] > 0.9).length;
      expect(smudged / visibleArea(print)).toBeGreaterThan(0.04);
      const clean = generatePrint({ subtype: "plain-whorl" }, seed);
      expect(clean.clarity.every((v) => v === 1)).toBe(true);
    });

    it.each([421, 422, 423, 424])("turns a rotated print without changing its shape (seed %i)", (seed) => {
      const clean = generatePrint({ subtype: "left-loop" }, seed).answerKey;
      const rotated = generatePrint({ subtype: "left-loop", condition: { rotated: true } }, seed).answerKey;
      const arm = (key: typeof clean) => ({ x: key.deltas[0].x - key.cores[0].x, y: key.deltas[0].y - key.cores[0].y });
      const [a, b] = [arm(clean), arm(rotated)];
      expect(Math.hypot(b.x, b.y)).toBeCloseTo(Math.hypot(a.x, a.y), 6);
      const turn = Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)) * (180 / Math.PI);
      expect(turn).toBeGreaterThanOrEqual(10);
      expect(turn).toBeLessThanOrEqual(40);
    });

    it("rebuilds a messy print exactly from its seed and settings", () => {
      const settings = { subtype: "central-pocket-loop-whorl" as const, condition: { partial: true, smudged: true, rotated: true } };
      const a = generatePrint(settings, 77);
      const b = generatePrint(settings, 77);
      expect(b.ridges).toEqual(a.ridges);
      expect(b.clarity).toEqual(a.clarity);
      expect(b.answerKey).toEqual(a.answerKey);
    });
  });

  describe("second impressions of the same finger", () => {
    /** Where a minutia of `print` sits on the finger itself, before the print was turned. */
    const onFinger = (print: Print, at: Point) => rotate(at, TURN_CENTER, -print.rotation);

    it.each([
      ["left-loop", 501],
      ["plain-whorl", 502],
      ["tented-arch", 503],
      ["double-loop-whorl", 504],
    ] as const)("finds the same minutiae in a turned, smudged second impression (%s)", (subtype, seed) => {
      const first = generatePrint({ subtype }, seed);
      const second = generatePrint({ subtype, impression: 1, condition: { rotated: true, smudged: true } }, seed);
      expect(Math.abs(second.rotation)).toBeGreaterThan(0.2);
      const found = second.answerKey.minutiae;
      expect(found.length).toBeGreaterThan(10);
      let samePlace = 0;
      let sameKind = 0;
      for (const m of found) {
        const at = onFinger(second, m.at);
        const near = first.answerKey.minutiae.find((f) => Math.hypot(f.at.x - at.x, f.at.y - at.y) < RIDGE_PERIOD);
        if (near) samePlace++;
        if (near?.kind === m.kind) sameKind++;
      }
      expect(samePlace / found.length).toBeGreaterThan(0.85);
      expect(sameKind / found.length).toBeGreaterThan(0.75);
    });

    it("gives each impression its own messiness", () => {
      const settings = { subtype: "right-loop" as const, condition: { partial: true, smudged: true, rotated: true } };
      const a = generatePrint(settings, 511);
      const b = generatePrint({ ...settings, impression: 1 }, 511);
      expect(b.rotation).not.toBe(a.rotation);
      expect(b.clarity).not.toEqual(a.clarity);
    });

    it("leaves the first impression as it was", () => {
      const settings = { subtype: "plain-arch" as const, condition: { smudged: true, partial: true } };
      expect(generatePrint({ ...settings, impression: 0 }, 512).clarity).toEqual(generatePrint(settings, 512).clarity);
    });
  });
});
