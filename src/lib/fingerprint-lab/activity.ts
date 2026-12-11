import type { MinutiaKind, PrintSettings } from "#lib/fingerprints/types.ts";

/**
 * A Fingerprint Lab activity: what a teacher builds in the Fingerprint
 * Generator and sends to a class as a student link (GLOSSARY.md, ADR 0003).
 */

/** Which print a question shows: rebuilt exactly from its seed and settings. */
export interface PrintRef {
  seed: number;
  settings: PrintSettings;
}

/**
 * A Classify question: mark the core(s) and delta(s), name the pattern
 * subtype, and give the ridge count to each delta.
 */
export interface ClassifyQuestion {
  kind: "classify";
  print: PrintRef;
}

/**
 * A Minutiae question. "name": the app circles `count` minutiae and the
 * student names each kind. "find": the student marks and names `count`
 * minutiae anywhere on the print.
 */
export interface MinutiaeQuestion {
  kind: "minutiae";
  style: "name" | "find";
  count: number;
  /** The kinds that may be circled; null for any kind. */
  kinds: MinutiaKind[] | null;
  print: PrintRef;
}

/**
 * A Compare question: an unknown print (lifted from a crime scene) against
 * one or more known prints (inked on a card, so always clean). A known print
 * with the unknown print's seed and pattern is the same finger: an
 * identification. Any other is an exclusion. With several known prints it's
 * a lineup.
 */
export interface CompareQuestion {
  kind: "compare";
  unknown: PrintRef;
  knowns: PrintRef[];
}

export type Question = ClassifyQuestion | MinutiaeQuestion | CompareQuestion;

/** How many known prints a Compare question can hold. */
export const KNOWN_PRINTS = { min: 1, max: 6 } as const;

/** Whether known print `index` came from the same finger as the unknown print. */
export const sameFinger = (question: CompareQuestion, index: number) =>
  question.knowns[index].seed === question.unknown.seed &&
  question.knowns[index].settings.subtype === question.unknown.settings.subtype;

/**
 * Every print a question shows, in order. In a Compare question the unknown
 * print comes first, as the finger's second impression, so it differs from a
 * matching known print the way a crime scene print differs from an inked one.
 */
export function printsOf(question: Question): PrintRef[] {
  if (question.kind !== "compare") return [question.print];
  const { seed, settings } = question.unknown;
  return [{ seed, settings: { ...settings, impression: 1 } }, ...question.knowns];
}

/** How many minutiae a question can ask for. */
export const MINUTIAE_COUNT = { min: 1, max: 20 } as const;

export interface Activity {
  title: string;
  questions: Question[];
  /** How many matching minutiae an identification needs (Illinois uses 8). */
  matchThreshold: number;
}

export const DEFAULT_MATCH_THRESHOLD = 8;
export const MAX_QUESTIONS = 40;
/** In UTF-8 bytes, which is what the link stores. */
export const MAX_TITLE_BYTES = 120;
