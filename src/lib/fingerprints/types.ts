/**
 * The words here follow GLOSSARY.md: a print has a pattern subtype, cores,
 * deltas, ridge counts and minutiae.
 */

export interface Point {
  x: number;
  y: number;
}

export type PatternType = "loop" | "whorl" | "arch";

export type PatternSubtype =
  | "left-loop"
  | "right-loop"
  | "plain-whorl"
  | "central-pocket-loop-whorl"
  | "double-loop-whorl"
  | "plain-arch"
  | "tented-arch";

export type MinutiaKind =
  | "ridge-ending"
  | "bifurcation"
  | "double-bifurcation"
  | "trifurcation"
  | "short-ridge"
  | "dot"
  | "enclosure"
  | "bridge"
  | "spur";

export interface Minutia {
  kind: MinutiaKind;
  /** Where it is, in print pixels. */
  at: Point;
}

/** The ridges crossed by a straight line from a core to a delta, not counting either. */
export interface RidgeCount {
  core: Point;
  delta: Point;
  count: number;
}

/** Everything a student could be asked about a print, with the right answers. */
export interface AnswerKey {
  subtype: PatternSubtype;
  cores: Point[];
  deltas: Point[];
  ridgeCounts: RidgeCount[];
  minutiae: Minutia[];
}

/** What a teacher chooses for a print. The seed fills in everything else. */
/**
 * How messy a print is. A clean print is a whole, upright inked fingertip; a
 * print lifted from a crime scene may be partial, smudged or rotated, in any
 * combination.
 */
export interface Condition {
  partial?: boolean;
  smudged?: boolean;
  rotated?: boolean;
}

export interface PrintSettings {
  subtype: PatternSubtype;
  /** Leave out for a clean print. */
  condition?: Condition;
  /**
   * Which impression of the finger this is. Every impression of one seed has
   * the same ridges and minutiae; each gets its own smudges, cut and turn.
   * Leave out (or 0) for the first.
   */
  impression?: number;
}

export interface Print {
  seed: number;
  settings: PrintSettings;
  width: number;
  height: number;
  /** Ridge strength per pixel, row by row: above 0 is ridge, below 0 is furrow. */
  ridges: Float32Array;
  /** The shape of the fingertip: 1 inside, fading to 0 at the edge. */
  outline: Float32Array;
  /** How much ink reached each pixel, 0 to 1: the outline with uneven pressure. */
  ink: Float32Array;
  /** How clearly the ridges show, 0 to 1: below 1 where the print is smudged. */
  clarity: Float32Array;
  /** How far the print is turned, in radians (0 unless rotated), around TURN_CENTER. */
  rotation: number;
  answerKey: AnswerKey;
}
