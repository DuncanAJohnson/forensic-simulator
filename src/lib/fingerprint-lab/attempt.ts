import type { ClassifyAnswer, ClassifyResult } from "./classify.ts";

/**
 * One student's run through one activity: their name, their answers so far,
 * and for each question how many tries it took and their first wrong answer,
 * for the practice report. Kept only in the student's own browser.
 */

export interface QuestionWork {
  /** Checks of a finished answer; checking an unfinished one isn't a try. */
  tries: number;
  solved: boolean;
  firstWrong: { answer: ClassifyAnswer; result: ClassifyResult } | null;
}

export interface Attempt {
  name: string;
  startedAt: string;
  /** The answer on screen for each question, so a reload loses nothing. */
  answers: ClassifyAnswer[];
  work: QuestionWork[];
}

export function startAttempt(name: string, questionCount: number, now = new Date()): Attempt {
  return {
    name,
    startedAt: now.toISOString(),
    answers: Array.from({ length: questionCount }, () => ({ subtype: null, cores: [], deltas: [] })),
    work: Array.from({ length: questionCount }, () => ({ tries: 0, solved: false, firstWrong: null })),
  };
}

/** The attempt after the student checks question `index`. */
export function recordCheck(attempt: Attempt, index: number, answer: ClassifyAnswer, result: ClassifyResult): Attempt {
  const work = attempt.work[index];
  if (!result.complete || work.solved) return attempt;
  const updated: QuestionWork = {
    tries: work.tries + 1,
    solved: result.correct,
    firstWrong: work.firstWrong ?? (result.correct ? null : { answer, result }),
  };
  return { ...attempt, work: attempt.work.map((w, i) => (i === index ? updated : w)) };
}

export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Keys must never change once the site is live, or saved work disappears. */
const attemptKey = (link: string) => `fingerprint-lab:attempt:${link}`;
export const NAME_KEY = "fingerprint-lab:name";

export function saveAttempt(storage: KeyValueStore, link: string, attempt: Attempt) {
  try {
    storage.setItem(attemptKey(link), JSON.stringify(attempt));
  } catch {
    // Full or blocked storage only costs the student resuming after a reload.
  }
}

/** The saved attempt at this link, or null if there's none that fits it. */
export function loadAttempt(storage: KeyValueStore, link: string, questionCount: number): Attempt | null {
  try {
    const saved = JSON.parse(storage.getItem(attemptKey(link)) ?? "null") as Attempt | null;
    const fits =
      !!saved &&
      typeof saved.name === "string" &&
      typeof saved.startedAt === "string" &&
      Array.isArray(saved.answers) &&
      Array.isArray(saved.work) &&
      saved.answers.length === questionCount &&
      saved.work.length === questionCount;
    return fits ? saved : null;
  } catch {
    return null;
  }
}

export function forgetAttempt(storage: KeyValueStore, link: string) {
  try {
    storage.removeItem(attemptKey(link));
  } catch {
    // Nothing to forget.
  }
}
