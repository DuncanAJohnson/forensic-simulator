import { MINUTIA_NAMES, SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
import type { AnswerKey, Minutia, Print } from "#lib/fingerprints/types.ts";
import { sameFinger, type Activity } from "./activity.ts";
import { matchingMinutiae, reasonHolds } from "./compare.ts";
import { pickCircled } from "./minutiae.ts";

/**
 * A paper version of an activity, for students without devices: every print
 * as an image beside its answer key image, and the answers as text.
 */

export interface PaperImage {
  name: string;
  /** Which question, and which of its prints (see printsOf). */
  question: number;
  print: number;
  answers: boolean;
  circled?: Minutia[];
  nameCircled?: boolean;
}

const number = (i: number) => `q${String(i + 1).padStart(2, "0")}`;

/** What each of a question's prints is called, unknown print first. */
function printNames(activity: Activity, i: number): string[] {
  const question = activity.questions[i];
  if (question.kind !== "compare") return ["print"];
  const knowns = question.knowns.length > 1 ? question.knowns.map((_, k) => `suspect-${k + 1}`) : ["known"];
  return ["unknown", ...knowns];
}

/** Every image of the paper version: each print, then its answer key. */
export function paperImages(activity: Activity, prints: Print[][]): PaperImage[] {
  return activity.questions.flatMap((question, i) =>
    printNames(activity, i).flatMap((name, p): PaperImage[] => {
      const base = `${number(i)}-${name}`;
      if (question.kind === "minutiae" && question.style === "name") {
        const circled = pickCircled(prints[i][p].answerKey, question.count, question.kinds, question.print.seed);
        return [
          { name: `${base}.png`, question: i, print: p, answers: false, circled, nameCircled: false },
          { name: `${base}-answer-key.png`, question: i, print: p, answers: false, circled, nameCircled: true },
        ];
      }
      return [
        { name: `${base}.png`, question: i, print: p, answers: false },
        { name: `${base}-answer-key.png`, question: i, print: p, answers: true },
      ];
    }),
  );
}

/** Pattern and ridge counts, as a line a teacher marks against. Left and right are as seen on the image. */
function classification(key: AnswerKey): string {
  const counts = key.ridgeCounts.length
    ? key.ridgeCounts
        .map(({ core, delta, count }) => (key.ridgeCounts.length > 1 ? `${count} (delta on the ${delta.x < core.x ? "left" : "right"})` : `${count}`))
        .join(", ")
    : "N/A";
  return `${SUBTYPE_NAMES[key.subtype]}. Cores: ${key.cores.length}, deltas: ${key.deltas.length}. Ridge count: ${counts}`;
}

export function answerSheet(activity: Activity, prints: Print[][]): string {
  const lines = [
    `${activity.title}: answers`,
    `Match threshold: ${activity.matchThreshold} matching minutiae`,
    "Each image's answer key has the same name with -answer-key on the end.",
    "",
  ];
  activity.questions.forEach((question, i) => {
    const [first] = prints[i];
    if (question.kind === "classify") {
      lines.push(`Q${i + 1}. Classify (${number(i)}-print.png)`, `  ${classification(first.answerKey)}`);
    } else if (question.kind === "minutiae") {
      if (question.style === "name") {
        lines.push(`Q${i + 1}. Name the circled minutiae (${number(i)}-print.png)`);
        pickCircled(first.answerKey, question.count, question.kinds, question.print.seed).forEach((m, c) =>
          lines.push(`  Circle ${c + 1}: ${MINUTIA_NAMES[m.kind]}`),
        );
      } else {
        lines.push(
          `Q${i + 1}. Find and label ${question.count} minutiae (${number(i)}-print.png)`,
          `  The answer key marks all ${first.answerKey.minutiae.length} minutiae the print shows.`,
        );
      }
    } else {
      lines.push(`Q${i + 1}. Compare (${number(i)}-unknown.png)`, `  Unknown print: ${classification(first.answerKey)}`);
      const lineup = question.knowns.length > 1;
      question.knowns.forEach((_, k) => {
        const known = prints[i][k + 1];
        const label = lineup ? `Suspect ${k + 1}` : "Known print";
        if (sameFinger(question, k)) {
          const shared = matchingMinutiae(
            { key: first.answerKey, rotation: first.rotation },
            { key: known.answerKey, rotation: known.rotation },
          );
          lines.push(`  ${label}: identification. ${shared} minutiae show in both prints.`);
        } else {
          const reasons = [
            reasonHolds("subtype", first.answerKey, known.answerKey) && "different pattern subtype",
            reasonHolds("ridge-count", first.answerKey, known.answerKey) && "different ridge count",
            "minutiae that don't agree",
          ].filter(Boolean);
          lines.push(`  ${label}: exclusion (${reasons.join("; ")}). ${classification(known.answerKey)}`);
        }
      });
    }
    lines.push("");
  });
  return lines.join("\n");
}
