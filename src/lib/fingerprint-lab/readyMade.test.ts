import { describe, expect, it } from "vitest";
import { generatePrint } from "#lib/fingerprints/print.ts";
import type { Print } from "#lib/fingerprints/types.ts";
import { printsOf, sameFinger, type CompareQuestion, type Question } from "./activity.ts";
import { matchingMinutiae, reasonHolds } from "./compare.ts";
import { decodeActivity, encodeActivity } from "./link.ts";
import { pickCircled } from "./minutiae.ts";
import { READY_MADE } from "./readyMade.ts";

const bySlug = (slug: string) => READY_MADE.find((r) => r.slug === slug)!.activity;
const draw = (question: Question): Print[] => printsOf(question).map((ref) => generatePrint(ref.settings, ref.seed));
const side = (print: Print) => ({ key: print.answerKey, rotation: print.rotation });
const compares = READY_MADE.flatMap((r) =>
  r.activity.questions.filter((q): q is CompareQuestion => q.kind === "compare").map((q) => [r.slug, q] as const),
);

describe("ready-made activities", () => {
  it("are the four the teacher asked for", () => {
    expect(READY_MADE.map((r) => r.activity.title)).toEqual([
      "Pattern types",
      "Name the minutiae",
      "Is it a match?",
      "Crime scene lineup",
    ]);
  });

  it.each(READY_MADE.map((r) => [r.slug, r.activity] as const))("%s survives the student link", (_, activity) => {
    expect(decodeActivity(encodeActivity(activity))).toEqual(activity);
  });

  it("covers every pattern subtype in Pattern types", () => {
    const questions = bySlug("pattern-types").questions;
    expect(questions).toHaveLength(8);
    const subtypes = new Set(questions.map((q) => (q.kind === "classify" ? q.print.settings.subtype : null)));
    expect([...subtypes].sort()).toEqual(
      ["central-pocket-loop-whorl", "double-loop-whorl", "left-loop", "plain-arch", "plain-whorl", "right-loop", "tented-arch"],
    );
  });

  it.each(bySlug("name-the-minutiae").questions.map((q, i) => [i + 1, q] as const))(
    "circles every minutia asked for, of several kinds, in Name the minutiae Q%i",
    (_, question) => {
      if (question.kind !== "minutiae") throw new Error("Not a Minutiae question");
      const [print] = draw(question);
      const circled = pickCircled(print.answerKey, question.count, question.kinds, question.print.seed);
      expect(circled).toHaveLength(question.count);
      expect(new Set(circled.map((m) => m.kind)).size).toBeGreaterThanOrEqual(4);
    },
  );

  it.each(compares)("has an answer students can back up in %s", (_, question) => {
    const [unknown, ...knowns] = draw(question);
    knowns.forEach((known, i) => {
      if (sameFinger(question, i)) {
        // Well past the match threshold of 8, so finding the pairs isn't a hunt.
        expect(matchingMinutiae(side(unknown), side(known))).toBeGreaterThanOrEqual(12);
      } else {
        // Every exclusion has a reason students can check, beyond "a minutia doesn't agree".
        const checkable =
          reasonHolds("subtype", unknown.answerKey, known.answerKey) ||
          reasonHolds("ridge-count", unknown.answerKey, known.answerKey);
        expect(checkable).toBe(true);
      }
    });
  });

  it("mixes identifications and exclusions in Is it a match?", () => {
    const verdicts = bySlug("is-it-a-match").questions.map((q) => q.kind === "compare" && sameFinger(q, 0));
    expect(verdicts).toHaveLength(4);
    expect(verdicts.filter(Boolean)).toHaveLength(2);
  });

  it("has six suspects and exactly one match in Crime scene lineup", () => {
    const [lineup] = bySlug("crime-scene-lineup").questions;
    if (lineup.kind !== "compare") throw new Error("Not a Compare question");
    expect(lineup.knowns).toHaveLength(6);
    expect(lineup.knowns.filter((_, i) => sameFinger(lineup, i))).toHaveLength(1);
  });
});
