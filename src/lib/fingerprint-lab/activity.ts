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

export type Question = ClassifyQuestion | MinutiaeQuestion;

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
