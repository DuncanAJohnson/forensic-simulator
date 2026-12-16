import { MINUTIA_NAMES, SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
import { newSeed } from "#lib/fingerprints/random.ts";
import type { Condition, MinutiaKind, PatternSubtype } from "#lib/fingerprints/types.ts";
import { KNOWN_PRINTS, MINUTIAE_COUNT, sameFinger, type PrintRef, type Question } from "./activity.ts";

/**
 * A question as a teacher edits it in the activity builder. Every kind's
 * settings are kept whatever the kind, so switching back and forth loses
 * nothing. For a Compare question, `subtype`, `condition` and `seed` are the
 * unknown print's.
 */
export interface Draft {
  id: number;
  kind: Question["kind"];
  subtype: PatternSubtype;
  condition: Required<Condition>;
  seed: number;
  style: "name" | "find";
  count: number;
  /** Kinds that may be circled; empty means any kind. */
  kinds: MinutiaKind[];
  /** How many known prints: 1 for one to one, more for a lineup. */
  suspects: number;
  /** One to one: whether the known print is the same finger. */
  match: boolean;
  /** Lineup: no suspect matches, or else suspect `matchAt` (counting from 0) does. */
  nobodyMatches: boolean;
  matchAt: number;
  /** The patterns of the known prints that aren't a match. */
  knownPattern: PatternSubtype | "same" | "mixed";
  /** A different finger for each known print slot, used when it isn't the match. */
  others: { seed: number; subtype: PatternSubtype }[];
}

export const SUBTYPES = Object.keys(SUBTYPE_NAMES) as PatternSubtype[];
export const MINUTIA_KINDS = Object.keys(MINUTIA_NAMES) as MinutiaKind[];
export const CONDITIONS = [
  ["partial", "Partial"],
  ["smudged", "Smudged"],
  ["rotated", "Rotated"],
] as const;

const randomSubtype = () => SUBTYPES[Math.floor(Math.random() * SUBTYPES.length)];
const otherFingers = () => Array.from({ length: KNOWN_PRINTS.max }, () => ({ seed: newSeed(), subtype: randomSubtype() }));

let nextId = 1;

/**
 * A new question of this kind, with a random pattern. A Compare question's
 * crime scene print starts partial and smudged, as a lifted print usually is.
 */
export function newDraft(kind: Question["kind"], subtype = randomSubtype()): Draft {
  return {
    id: nextId++,
    kind,
    subtype,
    condition: { partial: kind === "compare", smudged: kind === "compare", rotated: false },
    seed: newSeed(),
    style: "name",
    count: 6,
    kinds: [],
    suspects: 1,
    match: Math.random() < 0.5,
    nobodyMatches: false,
    matchAt: Math.floor(Math.random() * KNOWN_PRINTS.max),
    knownPattern: "same",
    others: otherFingers(),
  };
}

/** New prints for the question: a new finger, and new other fingers and a new match for a Compare question. */
export function reprint(draft: Draft) {
  draft.seed = newSeed();
  draft.others = otherFingers();
  draft.match = Math.random() < 0.5;
  draft.matchAt = Math.floor(Math.random() * KNOWN_PRINTS.max);
}

const clamp = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(n) || min));

/** How many known prints the question will really have. */
export const suspectCount = (draft: Draft) => clamp(draft.suspects, KNOWN_PRINTS);

/** Which known print is the same finger as the unknown print, or -1 for none. */
export function matchIndex(draft: Draft): number {
  const count = suspectCount(draft);
  if (count === 1) return draft.match ? 0 : -1;
  return draft.nobodyMatches ? -1 : draft.matchAt % count;
}

function printRef(draft: Draft): PrintRef {
  const condition = Object.fromEntries(Object.entries(draft.condition).filter(([, on]) => on));
  return {
    seed: draft.seed,
    settings: Object.keys(condition).length ? { subtype: draft.subtype, condition } : { subtype: draft.subtype },
  };
}

/** The question as it goes into the activity and its link. */
export function toQuestion(draft: Draft): Question {
  const print = printRef(draft);
  if (draft.kind === "classify") return { kind: "classify", print };
  if (draft.kind === "minutiae") {
    return {
      kind: "minutiae",
      style: draft.style,
      count: clamp(draft.count, MINUTIAE_COUNT),
      kinds: draft.kinds.length ? [...draft.kinds] : null,
      print,
    };
  }
  const match = matchIndex(draft);
  const knowns = draft.others.slice(0, suspectCount(draft)).map((other, i): PrintRef => {
    if (i === match) return { seed: draft.seed, settings: { subtype: draft.subtype } };
    const subtype =
      draft.knownPattern === "same" ? draft.subtype : draft.knownPattern === "mixed" ? other.subtype : draft.knownPattern;
    // Never the unknown finger by accident.
    const seed = other.seed === draft.seed && subtype === draft.subtype ? (other.seed + 1) % 2 ** 31 : other.seed;
    return { seed, settings: { subtype } };
  });
  return { kind: "compare", unknown: print, knowns };
}

/** A saved question, back in the builder to edit. */
export function fromQuestion(question: Question): Draft {
  const print = question.kind === "compare" ? question.unknown : question.print;
  const draft: Draft = {
    ...newDraft(question.kind, print.settings.subtype),
    seed: print.seed,
    condition: {
      partial: !!print.settings.condition?.partial,
      smudged: !!print.settings.condition?.smudged,
      rotated: !!print.settings.condition?.rotated,
    },
  };
  if (question.kind === "minutiae") {
    Object.assign(draft, { style: question.style, count: question.count, kinds: [...(question.kinds ?? [])] });
  }
  if (question.kind === "compare") {
    const match = question.knowns.findIndex((_, i) => sameFinger(question, i));
    const others = question.knowns.filter((_, i) => i !== match).map((k) => k.settings.subtype);
    question.knowns.forEach((known, i) => {
      if (i !== match) draft.others[i] = { seed: known.seed, subtype: known.settings.subtype };
    });
    Object.assign(draft, {
      suspects: question.knowns.length,
      match: match === 0,
      nobodyMatches: match === -1,
      matchAt: Math.max(match, 0),
      knownPattern: others.every((t) => t === print.settings.subtype)
        ? "same"
        : others.every((t) => t === others[0])
          ? others[0]
          : "mixed",
    });
  }
  return draft;
}

export const KIND_NAMES: Record<Question["kind"], string> = {
  classify: "Classify",
  minutiae: "Minutiae",
  compare: "Compare",
};

/** What students do in each kind of question, for the teacher. */
export const KIND_TASKS: Record<Question["kind"], string> = {
  classify: "Mark the core and deltas, name the pattern and count the ridges.",
  minutiae: "Name the circled minutiae, or find and label minutiae anywhere on the print.",
  compare: "Decide whether a crime scene print matches one known print or a lineup of suspects.",
};

/** One line saying what a question asks, for the list of questions. */
export function describe(question: Question): string {
  const pattern = (ref: PrintRef) => SUBTYPE_NAMES[ref.settings.subtype].toLowerCase();
  const condition = (ref: PrintRef) =>
    CONDITIONS.filter(([key]) => ref.settings.condition?.[key])
      .map(([, name]) => name.toLowerCase())
      .join(", ");
  const withCondition = (ref: PrintRef) => [pattern(ref), condition(ref)].filter(Boolean).join(", ");
  if (question.kind === "classify") return capitalize(withCondition(question.print));
  if (question.kind === "minutiae") {
    const what =
      question.style === "name" ? `Name ${question.count} circled minutiae` : `Find and label ${question.count} minutiae`;
    return `${what} on a ${withCondition(question.print)}`;
  }
  const count = question.knowns.length;
  const match = question.knowns.findIndex((_, i) => sameFinger(question, i));
  if (count === 1) return `Crime scene ${withCondition(question.unknown)} against one known print: ${match === 0 ? "a match" : "not a match"}`;
  return `Crime scene ${withCondition(question.unknown)} against ${count} suspects: ${match === -1 ? "nobody matches" : `suspect ${match + 1} matches`}`;
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
