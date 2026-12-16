import type { Condition, MinutiaKind, PatternSubtype } from "#lib/fingerprints/types.ts";
import {
  KNOWN_PRINTS,
  MAX_QUESTIONS,
  MAX_TITLE_BYTES,
  sameFinger,
  type Activity,
  type PrintRef,
  type Question,
} from "./activity.ts";
import { fromBase64Url, toBase64Url } from "./base64url.ts";
import { BitReader, BitWriter } from "./bits.ts";

/**
 * The student link carries the whole activity after the "#", so it needs no
 * server (ADR 0003). Prints take only a few bytes each, because a print is
 * rebuilt exactly from its seed and settings.
 *
 * Format, version 1: one byte for the version, then bits:
 *   title: byte length (7 bits), then its UTF-8 bytes
 *   match threshold (5 bits)
 *   number of questions (6 bits)
 *   each question: its kind (3 bits, see KINDS), then
 *     classify: a print
 *     minutiae: style (1 bit: 0 name the circled ones, 1 find and label),
 *       how many (5 bits), which kinds may be circled (9 bits, one per
 *       MINUTIA_KINDS; all 0 means any kind), then a print
 *     compare: the unknown print, how many known prints (3 bits), then for
 *       each known print 1 bit: 1 if it's the same finger as the unknown
 *       print, else 0 then its seed (31 bits) and pattern (3 bits). Known
 *       prints are always clean.
 *   each print: seed (31 bits), pattern subtype (3 bits, see SUBTYPES),
 *     condition: partial, smudged, rotated (1 bit each)
 * It's all base64url text. Every version ever shared must keep opening.
 */
const VERSION = 1;

/** Stored by their position in these lists: append only, never reorder. */
const KINDS: Question["kind"][] = ["classify", "minutiae", "compare"];
const SUBTYPES: PatternSubtype[] = [
  "left-loop",
  "right-loop",
  "plain-whorl",
  "central-pocket-loop-whorl",
  "double-loop-whorl",
  "plain-arch",
  "tented-arch",
];
const MESSES: (keyof Condition)[] = ["partial", "smudged", "rotated"];
const MINUTIA_KINDS: MinutiaKind[] = [
  "ridge-ending",
  "bifurcation",
  "double-bifurcation",
  "trifurcation",
  "short-ridge",
  "dot",
  "enclosure",
  "bridge",
  "spur",
];

function writeQuestion(writer: BitWriter, question: Question) {
  writer.write(KINDS.indexOf(question.kind), 3);
  if (question.kind === "compare") {
    const { unknown, knowns } = question;
    if (knowns.length < KNOWN_PRINTS.min || knowns.length > KNOWN_PRINTS.max) throw new Error("Wrong number of known prints");
    writePrint(writer, unknown);
    writer.write(knowns.length, 3);
    knowns.forEach((known, i) => {
      const same = sameFinger(question, i);
      writer.write(same ? 1 : 0, 1);
      if (same) return;
      writeSeed(writer, known.seed);
      writer.write(SUBTYPES.indexOf(known.settings.subtype), 3);
    });
    return;
  }
  if (question.kind === "minutiae") {
    if (!Number.isInteger(question.count) || question.count < 1 || question.count > 31) throw new Error("Count out of range");
    writer.write(question.style === "find" ? 1 : 0, 1);
    writer.write(question.count, 5);
    for (const kind of MINUTIA_KINDS) writer.write(question.kinds?.includes(kind) ? 1 : 0, 1);
  }
  writePrint(writer, question.print);
}

function readQuestion(reader: BitReader): Question {
  const kind = KINDS[reader.read(3)];
  if (kind === "classify") return { kind, print: readPrint(reader) };
  if (kind === "compare") {
    const unknown = readPrint(reader);
    const count = reader.read(3);
    if (count < KNOWN_PRINTS.min || count > KNOWN_PRINTS.max) throw new Error("Wrong number of known prints");
    const knowns: PrintRef[] = [];
    for (let i = 0; i < count; i++) {
      if (reader.read(1)) {
        knowns.push({ seed: unknown.seed, settings: { subtype: unknown.settings.subtype } });
        continue;
      }
      const seed = reader.read(SEED_BITS);
      const subtype = SUBTYPES[reader.read(3)];
      if (!subtype) throw new Error("Unknown pattern");
      knowns.push({ seed, settings: { subtype } });
    }
    return { kind, unknown, knowns };
  }
  if (kind === "minutiae") {
    const style = reader.read(1) ? "find" : "name";
    const count = reader.read(5);
    if (count < 1) throw new Error("No minutiae");
    const kinds = MINUTIA_KINDS.filter(() => reader.read(1) === 1);
    return { kind, style, count, kinds: kinds.length ? kinds : null, print: readPrint(reader) };
  }
  throw new Error("Unknown question kind");
}

const SEED_BITS = 31;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function writeSeed(writer: BitWriter, seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** SEED_BITS) throw new Error("Seed out of range");
  writer.write(seed, SEED_BITS);
}

function writePrint(writer: BitWriter, { seed, settings }: PrintRef) {
  writeSeed(writer, seed);
  writer.write(SUBTYPES.indexOf(settings.subtype), 3);
  for (const mess of MESSES) writer.write(settings.condition?.[mess] ? 1 : 0, 1);
}

function readPrint(reader: BitReader): PrintRef {
  const seed = reader.read(SEED_BITS);
  const subtype = SUBTYPES[reader.read(3)];
  if (!subtype) throw new Error("Unknown pattern");
  const condition: Condition = {};
  for (const mess of MESSES) if (reader.read(1)) condition[mess] = true;
  return {
    seed,
    settings: Object.keys(condition).length ? { subtype, condition } : { subtype },
  };
}

export function encodeActivity(activity: Activity): string {
  const title = encoder.encode(activity.title);
  if (title.length > MAX_TITLE_BYTES) throw new Error("Title too long");
  const { questions, matchThreshold } = activity;
  if (questions.length < 1 || questions.length > MAX_QUESTIONS) throw new Error("1 to 40 questions");
  if (!Number.isInteger(matchThreshold) || matchThreshold < 1 || matchThreshold > 31)
    throw new Error("Match threshold out of range");

  const writer = new BitWriter();
  writer.write(VERSION, 8);
  writer.write(title.length, 7);
  for (const byte of title) writer.write(byte, 8);
  writer.write(matchThreshold, 5);
  writer.write(questions.length, 6);
  for (const question of questions) writeQuestion(writer, question);
  return toBase64Url(writer.finish());
}

/** The activity in a link, or null when the link is broken or from a newer site. */
export function decodeActivity(text: string): Activity | null {
  const bytes = fromBase64Url(text);
  if (!bytes || bytes.length === 0) return null;
  try {
    const reader = new BitReader(bytes);
    if (reader.read(8) !== VERSION) return null;
    const title = new Uint8Array(reader.read(7));
    for (let i = 0; i < title.length; i++) title[i] = reader.read(8);
    const matchThreshold = reader.read(5);
    const count = reader.read(6);
    if (count < 1 || count > MAX_QUESTIONS || matchThreshold < 1) return null;
    const questions: Question[] = [];
    for (let i = 0; i < count; i++) questions.push(readQuestion(reader));
    if (!reader.done) return null;
    return { title: decoder.decode(title), matchThreshold, questions };
  } catch {
    return null;
  }
}

/** The full student link for an activity, on this site's address. */
export function studentLink(origin: string, activity: Activity): string {
  return `${origin}/fingerprint-lab/a#${encodeActivity(activity)}`;
}
