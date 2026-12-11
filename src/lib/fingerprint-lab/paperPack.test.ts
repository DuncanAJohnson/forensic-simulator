import { describe, expect, it } from "vitest";
import { generatePrint } from "#lib/fingerprints/print.ts";
import { printsOf, type Activity } from "./activity.ts";
import { pickCircled } from "./minutiae.ts";
import { answerSheet, paperImages } from "./paperPack.ts";

const activity: Activity = {
  title: "Paper test",
  matchThreshold: 8,
  questions: [
    { kind: "classify", print: { seed: 2106, settings: { subtype: "plain-arch" } } },
    { kind: "minutiae", style: "name", count: 3, kinds: null, print: { seed: 3101, settings: { subtype: "left-loop" } } },
    {
      kind: "compare",
      unknown: { seed: 5100, settings: { subtype: "right-loop", condition: { smudged: true } } },
      knowns: [
        { seed: 5401, settings: { subtype: "plain-arch" } },
        { seed: 5100, settings: { subtype: "right-loop" } },
      ],
    },
  ],
};
const prints = activity.questions.map((q) => printsOf(q).map((ref) => generatePrint(ref.settings, ref.seed)));

describe("paperImages", () => {
  const images = paperImages(activity, prints);

  it("names every print and its answer key so they pair up", () => {
    expect(images.map((i) => i.name)).toEqual([
      "q01-print.png",
      "q01-print-answer-key.png",
      "q02-print.png",
      "q02-print-answer-key.png",
      "q03-unknown.png",
      "q03-unknown-answer-key.png",
      "q03-suspect-1.png",
      "q03-suspect-1-answer-key.png",
      "q03-suspect-2.png",
      "q03-suspect-2-answer-key.png",
    ]);
  });

  it("circles the same minutiae on paper as in the Lab, naming them only on the answer key", () => {
    const circled = pickCircled(prints[1][0].answerKey, 3, null, 3101);
    const [student, key] = images.filter((i) => i.question === 1);
    expect(student).toMatchObject({ answers: false, circled, nameCircled: false });
    expect(key).toMatchObject({ answers: false, circled, nameCircled: true });
  });
});

describe("answerSheet", () => {
  const sheet = answerSheet(activity, prints);

  it("gives every answer a teacher needs to mark the paper version", () => {
    expect(sheet).toContain("Paper test");
    expect(sheet).toContain("Q1. Classify");
    expect(sheet).toContain("Plain arch");
    expect(sheet).toContain("Ridge count: N/A");
    const circled = pickCircled(prints[1][0].answerKey, 3, null, 3101);
    expect(sheet).toContain(`Circle 1: ${{ "ridge-ending": "Ridge ending", bifurcation: "Bifurcation", "double-bifurcation": "Double bifurcation", trifurcation: "Trifurcation", "short-ridge": "Short ridge", dot: "Dot", enclosure: "Enclosure", bridge: "Bridge", spur: "Spur" }[circled[0].kind]}`);
    expect(sheet).toContain("Suspect 1: exclusion (different pattern subtype");
    expect(sheet).toContain("Suspect 2: identification");
  });
});
