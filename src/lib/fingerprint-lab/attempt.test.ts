import { describe, expect, it } from "vitest";
import type { Question } from "./activity.ts";
import { loadAttempt, recordCheck, saveAttempt, startAttempt, type Attempt } from "./attempt.ts";

const CLASSIFY: Question = { kind: "classify", print: { seed: 1, settings: { subtype: "plain-arch" } } };
import type { ClassifyAnswer, ClassifyResult } from "./classify.ts";

const answer = (subtype: ClassifyAnswer["subtype"]): ClassifyAnswer => ({ subtype, cores: [], deltas: [] });
const result = (correct: boolean, complete = true) => ({ correct, complete }) as ClassifyResult;

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("a student's attempt", () => {
  it("records a question right on the first try", () => {
    const attempt = recordCheck(startAttempt("Sam", [CLASSIFY, CLASSIFY]), 0, answer("plain-arch"), result(true));
    expect(attempt.work[0]).toMatchObject({ tries: 1, solved: true, firstWrong: null });
    expect(attempt.work[1]).toMatchObject({ tries: 0, solved: false });
  });

  it("keeps the first wrong answer, not later ones", () => {
    let attempt = startAttempt("Sam", [CLASSIFY]);
    attempt = recordCheck(attempt, 0, answer("left-loop"), result(false));
    attempt = recordCheck(attempt, 0, answer("right-loop"), result(false));
    attempt = recordCheck(attempt, 0, answer("plain-whorl"), result(true));
    expect(attempt.work[0].tries).toBe(3);
    expect(attempt.work[0].solved).toBe(true);
    expect((attempt.work[0].firstWrong?.answer as ClassifyAnswer).subtype).toBe("left-loop");
  });

  it("doesn't count a check of an unfinished answer as a try", () => {
    const attempt = recordCheck(startAttempt("Sam", [CLASSIFY]), 0, answer(null), result(false, false));
    expect(attempt.work[0]).toMatchObject({ tries: 0, firstWrong: null });
  });

  it("stays solved once solved", () => {
    let attempt = recordCheck(startAttempt("Sam", [CLASSIFY]), 0, answer("left-loop"), result(true));
    attempt = recordCheck(attempt, 0, answer("right-loop"), result(false));
    expect(attempt.work[0]).toMatchObject({ solved: true, firstWrong: null, tries: 1 });
  });

  it("survives a reload on the same device, for the same link only", () => {
    const storage = memoryStorage();
    const attempt: Attempt = { ...startAttempt("Sam", [CLASSIFY, CLASSIFY]), answers: [answer("left-loop"), answer(null)] };
    saveAttempt(storage, "LINK-A", attempt);
    expect(loadAttempt(storage, "LINK-A", 2)).toEqual(attempt);
    expect(loadAttempt(storage, "LINK-B", 2)).toBeNull();
    // A saved attempt that doesn't fit the activity is ignored.
    expect(loadAttempt(storage, "LINK-A", 3)).toBeNull();
    storage.setItem("fingerprint-lab:attempt:LINK-C", "{not json");
    expect(loadAttempt(storage, "LINK-C", 2)).toBeNull();
  });
});
