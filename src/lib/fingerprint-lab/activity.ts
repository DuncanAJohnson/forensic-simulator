import type { PrintSettings } from "#lib/fingerprints/types.ts";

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

export type Question = ClassifyQuestion;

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
