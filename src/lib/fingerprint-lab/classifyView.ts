import type { Point } from "#lib/fingerprints/types.ts";
import { deltaName, type ClassifyAnswer, type ClassifyResult, type MarkMode } from "./classify.ts";
import type { PlateMark } from "./MarkingPlate.svelte";

/** A mark on the plate, with how to take it away again. */
export interface PlateItem {
  mark: PlateMark;
  remove: () => void;
}

/** A line of feedback after checking, marked right or wrong. */
export interface FeedbackLine {
  ok: boolean;
  text: string;
}

const verdict = (result: ClassifyResult | null, right: boolean | undefined): PlateMark["verdict"] =>
  result?.complete ? (right ? "right" : "wrong") : null;

/** The cores and deltas a student marked, as marks on the plate. */
export function classifyItems(answer: ClassifyAnswer, result: ClassifyResult | null, onedit: () => void): PlateItem[] {
  return [
    ...answer.cores.map((at, i) => ({
      mark: { at, shape: "circle" as const, name: "core", verdict: verdict(result, result?.cores[i]) },
      remove: () => {
        answer.cores.splice(i, 1);
        onedit();
      },
    })),
    ...answer.deltas.map((d, i) => ({
      mark: {
        at: d.at,
        shape: "triangle" as const,
        label: deltaName(i),
        name: `delta ${deltaName(i)}`,
        verdict: verdict(result, result?.deltas[i]?.placed),
      },
      remove: () => {
        answer.deltas.splice(i, 1);
        onedit();
      },
    })),
  ];
}

/** Adds a core or a delta where the student tapped. */
export function placeLandmark(answer: ClassifyAnswer, mode: MarkMode, at: Point) {
  if (mode === "core") answer.cores.push(at);
  else answer.deltas.push({ at, ridgeCount: null });
}

/** What was right and wrong in a checked classification. `of` names the print, e.g. "the unknown print". */
export function classifyFeedback(result: ClassifyResult, of = ""): FeedbackLine[] {
  const on = of ? ` on ${of}` : "";
  const lines: FeedbackLine[] = [
    {
      ok: result.subtypeRight,
      text: `The pattern subtype${of ? ` of ${of}` : ""} ${result.subtypeRight ? "is" : "isn't"} right.`,
    },
  ];
  const wrongCores = result.cores.filter((c) => !c).length;
  const wrongDeltas = result.deltas.filter((d) => !d.placed).length;
  const missed = (n: number, what: string) => (n > 1 ? `${n} ${what}s are missing${on}.` : `A ${what} is missing${on}.`);
  const off = (n: number, what: string) =>
    n > 1 ? `${n} ${what} marks${on} aren't on a ${what}.` : `A ${what} mark${on} isn't on a ${what}.`;
  const before = lines.length;
  if (result.missedCores) lines.push({ ok: false, text: missed(result.missedCores, "core") });
  if (wrongCores) lines.push({ ok: false, text: off(wrongCores, "core") });
  if (result.missedDeltas) lines.push({ ok: false, text: missed(result.missedDeltas, "delta") });
  if (wrongDeltas) lines.push({ ok: false, text: off(wrongDeltas, "delta") });
  if (lines.length === before) lines.push({ ok: true, text: `Every core and delta${on} is marked in the right place.` });
  result.deltas.forEach((d, i) => {
    if (d.countRight !== null)
      lines.push({ ok: d.countRight, text: `Delta ${deltaName(i)}${on}: the ridge count ${d.countRight ? "is" : "isn't"} right.` });
  });
  return lines;
}

/** What a student still has to fill in before checking a classification. */
export const classifyTodo = (answer: ClassifyAnswer) =>
  `choose a pattern subtype${answer.deltas.length ? " and give a ridge count for every delta" : ""}`;
