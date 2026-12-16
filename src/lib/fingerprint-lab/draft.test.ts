import { describe as group, expect, test } from "vitest";
import { describe, fromQuestion, matchIndex, newDraft, toQuestion } from "./draft.ts";
import { READY_MADE } from "./readyMade.ts";

group("editing a saved question", () => {
  test("every ready-made question comes back unchanged after a trip through the builder", () => {
    for (const ready of READY_MADE)
      for (const question of ready.activity.questions) expect(toQuestion(fromQuestion(question))).toEqual(question);
  });

  test("a lineup where nobody matches stays that way", () => {
    const draft = { ...newDraft("compare"), suspects: 4, nobodyMatches: true };
    const question = toQuestion(draft);
    expect(matchIndex(fromQuestion(question))).toBe(-1);
    expect(toQuestion(fromQuestion(question))).toEqual(question);
  });
});

group("the one-line description", () => {
  test("says what each kind of question asks", () => {
    const [patterns, minutiae, match, lineup] = READY_MADE.map((r) => r.activity.questions);
    expect(describe(patterns[0])).toBe("Plain arch");
    expect(describe(patterns[7])).toBe("Left loop, partial, rotated");
    expect(describe(minutiae[0])).toBe("Name 6 circled minutiae on a left loop");
    expect(describe(match[0])).toBe("Crime scene right loop, partial, smudged against one known print: a match");
    expect(describe(match[1])).toBe("Crime scene left loop, partial, rotated against one known print: not a match");
    expect(describe(lineup[0])).toBe("Crime scene right loop, partial, smudged, rotated against 6 suspects: suspect 4 matches");
  });
});
