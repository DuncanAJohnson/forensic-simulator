import type { MinutiaKind, PatternSubtype, PatternType } from "./types.ts";

/** What students and teachers see for each pattern subtype (GLOSSARY.md). */
export const SUBTYPE_NAMES: Record<PatternSubtype, string> = {
  "left-loop": "Left loop",
  "right-loop": "Right loop",
  "plain-whorl": "Plain whorl",
  "central-pocket-loop-whorl": "Central pocket loop whorl",
  "double-loop-whorl": "Double loop whorl",
  "plain-arch": "Plain arch",
  "tented-arch": "Tented arch",
};

export const PATTERN_TYPE_OF: Record<PatternSubtype, PatternType> = {
  "left-loop": "loop",
  "right-loop": "loop",
  "plain-whorl": "whorl",
  "central-pocket-loop-whorl": "whorl",
  "double-loop-whorl": "whorl",
  "plain-arch": "arch",
  "tented-arch": "arch",
};

export const MINUTIA_NAMES: Record<MinutiaKind, string> = {
  "ridge-ending": "Ridge ending",
  bifurcation: "Bifurcation",
  "double-bifurcation": "Double bifurcation",
  trifurcation: "Trifurcation",
  "short-ridge": "Short ridge",
  dot: "Dot",
  enclosure: "Enclosure",
  bridge: "Bridge",
  spur: "Spur",
};
