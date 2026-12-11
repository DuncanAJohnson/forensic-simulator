import type { Condition, PatternSubtype } from "#lib/fingerprints/types.ts";
import { DEFAULT_MATCH_THRESHOLD, type Activity, type PrintRef, type Question } from "./activity.ts";

/**
 * The ready-made activities that ship with the site, so a teacher can use the
 * Fingerprint Lab without building anything. Their seeds are fixed, and
 * readyMade.test.ts checks every print still suits its question. Changing a
 * seed changes the activity for any class already using its link.
 */

export interface ReadyMade {
  /** Stable name for the activity, used in file names. */
  slug: string;
  /** One or two sentences for the teacher. */
  blurb: string;
  activity: Activity;
}

const print = (subtype: PatternSubtype, seed: number, condition?: Condition): PrintRef =>
  condition ? { seed, settings: { subtype, condition } } : { seed, settings: { subtype } };

const classify = (subtype: PatternSubtype, seed: number, condition?: Condition): Question => ({
  kind: "classify",
  print: print(subtype, seed, condition),
});

const nameSix = (subtype: PatternSubtype, seed: number): Question => ({
  kind: "minutiae",
  style: "name",
  count: 6,
  kinds: null,
  print: print(subtype, seed),
});

const compare = (unknown: PrintRef, knowns: PrintRef[]): Question => ({ kind: "compare", unknown, knowns });

export const READY_MADE: ReadyMade[] = [
  {
    slug: "pattern-types",
    blurb:
      "Eight prints to classify, one of every pattern subtype plus a messy one. Students mark cores and deltas and count ridges.",
    activity: {
      title: "Pattern types",
      matchThreshold: DEFAULT_MATCH_THRESHOLD,
      questions: [
        classify("plain-arch", 2106),
        classify("left-loop", 2101),
        classify("plain-whorl", 2103),
        classify("tented-arch", 2107),
        classify("right-loop", 2102),
        classify("double-loop-whorl", 2105),
        classify("central-pocket-loop-whorl", 2104),
        classify("left-loop", 2108, { partial: true, rotated: true }),
      ],
    },
  },
  {
    slug: "name-the-minutiae",
    blurb: "Four prints with six minutiae circled on each. Students zoom in and name every circled minutia.",
    activity: {
      title: "Name the minutiae",
      matchThreshold: DEFAULT_MATCH_THRESHOLD,
      questions: [
        nameSix("left-loop", 3101),
        nameSix("plain-whorl", 3102),
        nameSix("right-loop", 3103),
        nameSix("double-loop-whorl", 3104),
      ],
    },
  },
  {
    slug: "is-it-a-match",
    blurb:
      "Four crime scene prints, each against one inked print: two identifications and two exclusions. Students back up each conclusion.",
    activity: {
      title: "Is it a match?",
      matchThreshold: DEFAULT_MATCH_THRESHOLD,
      questions: [
        compare(print("right-loop", 5100, { partial: true, smudged: true }), [print("right-loop", 5100)]),
        // The same pattern, but a different ridge count.
        compare(print("left-loop", 5301, { partial: true, rotated: true }), [print("left-loop", 5400)]),
        compare(print("tented-arch", 5302, { smudged: true }), [print("plain-arch", 5401)]),
        compare(print("plain-whorl", 5101, { smudged: true, rotated: true }), [print("plain-whorl", 5101)]),
      ],
    },
  },
  {
    slug: "crime-scene-lineup",
    blurb: "One print lifted from a crime scene against six suspects, three with the same pattern. Exactly one is a match.",
    activity: {
      title: "Crime scene lineup",
      matchThreshold: DEFAULT_MATCH_THRESHOLD,
      questions: [
        compare(print("right-loop", 6100, { partial: true, smudged: true, rotated: true }), [
          print("right-loop", 6201),
          print("left-loop", 6202),
          print("plain-whorl", 6203),
          print("right-loop", 6100),
          print("tented-arch", 6205),
          print("right-loop", 6204),
        ]),
      ],
    },
  },
];
